# Chennai Heat Guard — Native Android App (Kotlin + Jetpack Compose)

Native Android implementation of **Chennai Heat Guard / சென்னை வெப்பக் காப்பகம்**, built with **Kotlin 2.0**, **Jetpack Compose**, and **Material 3** using the **Coastal Almanac** design system.

## Included Features
- **Coastal Almanac Theme:** Daylight-first Sea-Salt (`#F4F7F6`) & Limestone (`#FFFFFF`) surfaces with Bay Teal (`#0B3B3C`) chrome, Terracotta Sun (`#D95D39`) accents, **Deep-Sea Twilight** Dark Mode, **Sunlight High Contrast**, and **Large Text** scaling.
- **Live Weather + Exact NOAA Rothfusz Heat Index:** Fetches real-time hourly readings from **Open-Meteo** (`Asia/Kolkata`) across all **10 Chennai zones** (plus on-demand device GPS via `FusedLocationProviderClient`) with persistent offline `SharedPreferences` caching.
- **Interactive 06:00–22:00 Sun-Arc & Heat Curve:** Native Compose `Canvas` solar trajectory and heat curve with midday `12:00–16:00` peak shading, spring-animated sun disc, direct drag/tap scrubbing, and accessible slider.
- **Bilingual Parity (English / தமிழ்):** Instant `EN` / `தமிழ்` toggle in the top header across all risk verdicts, advisories, 16 relief spots, safety tips, and alerts.
- **Relief Spots Directory:** All **16 curated Chennai relief points** (Water / Shade / Cooling) sorted by Haversine distance, featuring a highlighted **"Closest to You"** Bay Teal card and 1-tap Google Maps directions.
- **Alerts, 15-Min Break Log & 108 Emergency:** Persistent daily break counter (auto-resets per IST day), 1-tap `tel:108` dialer CTA, safety tips carousel, and native Android heat-rise notifications (`NotificationCompat`).

## How to Build the Installable `.apk`

### Option A — Cloud Build via GitHub Actions (No Local SDK Needed)
1. Push this repository to GitHub.
2. Open the **Actions** tab → select **Build Android APK** → click **Run workflow** (or it runs automatically on changes to `android-app/`).
3. Download the **`ChennaiHeatGuard-debug-apk`** artifact (`app-debug.apk`) and install it on your Android phone.

### Option B — Build Locally in Android Studio
1. Open the `android-app/` folder in **Android Studio** (Ladybug or newer, JDK 17).
2. Let Gradle sync automatically (Android Studio installs SDK 35 if missing).
3. Click **Run** to launch on an emulator or USB Android device, or **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
