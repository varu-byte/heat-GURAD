# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary — Outdoor Workers in Chennai:** Construction laborers, street vendors, delivery partners, sanitation crews, traffic police, and auto-rickshaw drivers working exposed outdoor shifts in extreme urban heat. They need immediate, glanceable, hyper-local heat risk awareness and actionable safety guidance in English or Tamil (தமிழ்) while on the move.
- **Secondary — Civic / Municipal Authority Reviewers (`/authority`):** Officials or evaluators (modeled on Greater Chennai Corporation public health and ward operations) reviewing citywide heat hotspots, ward-level relief gaps, and prototype alert-escalation workflows.

## Product Purpose

Chennai Heat Guard (சென்னை வெப்பக் காப்பகம்) is a prototype / portfolio and hackathon web application built to help shield Chennai's outdoor workforce from heat stress and heat stroke. It turns live meteorological readings into immediate, ward-level Heat Index (°C) risk states, plain-language bilingual safety advisories, safer shift-hour awareness, and nearby relief discovery—paired with a secondary authority view for hotspot and relief-gap monitoring.

Success means an outdoor worker can open the PWA mid-shift—even in direct sunlight or on a weak connection—and understand within seconds how dangerous the current heat is in their area and what protective action to take next.

## Positioning

Hyper-local Chennai heat risk monitoring and bilingual (English / தமிழ்) outdoor worker safety guidance. Rather than showing generic citywide air temperatures, Chennai Heat Guard computes street-relevant NOAA Rothfusz Heat Index risk across 10 Chennai wards/zones (or the worker's GPS point), translates it into actionable outdoor-shift guidance in both English and Tamil, and connects risk directly to Chennai-local relief context (Amma Kudineer water points, shade spots, cooling centers, ORS, and 108 emergency access).

## Operating Context

- **Worker PWA (`/` — Primary Surface):** Mobile-first Progressive Web App used outdoors in direct Chennai sunlight, often one-handed during active shifts, on budget Android devices and intermittent mobile data (requires offline caching and local fallbacks).
- **Authority Portal (`/authority` — Secondary Surface):** Desktop/tablet web dashboard for inspecting live heat hotspots across Chennai zones, reviewing 500 m relief-gap priority rankings, and demonstrating alert escalation workflows.

## Capabilities and Constraints

- **Core Worker PWA capabilities:**
  - First-time worker onboarding (`SignUpScreen` via anonymous Firebase Auth: name, 10-digit Indian mobile number, email, primary Chennai area, language, consent, optional GPS & heat-rise notifications) plus editable profile and account deletion (`WorkerSettings`).
  - Live Heat Index monitoring across 10 Chennai zones (`koyambedu`, `t-nagar`, `guindy`, `marina`, `ennore`, `velachery`, `tambaram`, `anna-nagar`, `adyar`, `perambur`) plus on-demand browser GPS weather lookup with automatic fallback to the nearest core area if location is denied.
  - Four explicit risk levels (`Low`, `Moderate`, `High`, `Extreme`) paired with English and Tamil safety advice, 06:00–22:00 hourly workday risk timeline, and safer vs. avoid-work windows.
  - Supporting prototype worker modules already in the codebase: Interactive Heat Map (`WorkerMap`), Cool Route solar-geometry shade routing (`WorkerCoolRoute`), Nearby Relief directory (`WorkerNearby`), Forecast Uncertainty panel (`ForecastUncertaintyPanel`), and Alerts / 15-minute rest break logging / medical guide & 108 emergency dial (`WorkerAlerts`).
- **Secondary Authority Portal capabilities (`/authority`):**
  - Hotspots map and ward relief-gap priority table (500 m Haversine distance against static relief inventory).
  - Midday rest window guidance (`12:00–16:00`), which must always be labeled as a **Recommendation** and **Not Enforced**.
  - Prototype Alert Escalation Center, Locations & Recipients Manager, Escalation Settings, and AI escalation analysis (gated by Firebase Google sign-in admin check).
- **Hard constraints:**
  - Prototype stage: never present modeled civic features, demo SMS dispatches, or simulated sensor inputs as official government operations or live municipal deployments.
  - Privacy constraint: on-demand GPS coordinates are used for point weather/distance lookup and must remain transparent and user-controlled.

## Brand Commitments

- **Product Name:** Chennai Heat Guard / சென்னை வெப்பக் காப்பகம்.
- **Bilingual Parity:** English (`en`) and Tamil (`ta`) are co-equal across all worker-facing labels, risk states, and safety advisories.
- **Voice:** Calm, direct, protective, plain-language public-safety guidance written for working people under heat stress—never bureaucratic, salesy, or alarmist.
- **Existing Assets:** PWA icons and web manifest in `public/` (`manifest.json`, `icon.svg`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`).

## Evidence on Hand

- **Real & live in this repository:**
  - Live hourly meteorological data (`temperature_2m`, `relative_humidity_2m`) fetched from the **Open-Meteo API** and processed through the **NOAA Rothfusz Heat Index** calculation (`services/weather.ts`, `src/utils/heatIndex.ts`).
  - Curated static dataset of **16 Chennai relief points** (shade, water / Amma Kudineer, cooling centers) in `data/relief-points.json`.
  - Bilingual English/Tamil copy catalog in `src/utils/translations.ts`.
  - PWA icons and manifest in `public/`.
- **Explicit absences — do NOT fabricate or claim in copy or UI:**
  - No official Greater Chennai Corporation (GCC) partnership, endorsement, or government deployment.
  - No physically deployed ESP32/DHT22 street sensors streaming live telemetry (the `/api/sensor` ingestion route is a prototype capability only).
  - No live production SMS dispatch to real outdoor workers or municipal ward officers.
  - No verified field trials, worker testimonials, active user counts, or health outcome metrics.

## Product Principles

1. **Clarity in seconds under heat stress:** Lead with current heat risk and concrete protective action; keep secondary telemetry out of the way of an outdoor worker's immediate decision.
2. **First-class English / தமிழ் parity:** Every worker-facing status, warning, and action must read naturally in both Tamil and English without truncation or second-class layout.
3. **Field-ready resilience:** Design and engineer for direct sunlight glare, large touch targets, intermittent connectivity, and low-friction recovery when GPS or network fails.
4. **Strict truthfulness about live vs. prototype capabilities:** Ground every claim in real Open-Meteo readings and curated Chennai data; never imply official municipal endorsement, live hardware sensors, or active SMS broadcasts that do not exist.
5. **Worker PWA first, Authority Portal second:** Optimize primary workflows for outdoor workers on mobile while maintaining a clean, coherent secondary portal at `/authority`.

## Accessibility & Inclusion

- **Bilingual script support:** English and Tamil (`Noto Sans` and `Noto Sans Tamil`) across all worker views.
- **Outdoor visibility & legibility:** Built-in High Contrast mode (for direct sunlight glare), Large Text mode, and Dark/Light theme support.
- **Non-color-dependent risk signaling:** Every heat risk state (`Low`, `Moderate`, `High`, `Extreme`) must pair color with an explicit text label and icon.
- **Motor & motion accessibility:** Minimum 48px interactive touch targets for outdoor mobile handling, visible keyboard focus rings, and `prefers-reduced-motion` support.
- **Offline resilience:** Service-worker PWA caching and local fallbacks for low-connectivity field use.
