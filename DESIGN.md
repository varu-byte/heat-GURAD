---
name: Chennai Heat Guard
description: Daylight-first Coastal Almanac thermal-safety utility pairing Sea-Salt paper and Bay Teal chrome with Terracotta solar guidance and high-legibility bilingual typography.
colors:
  bay-teal: "#0B3B3C"
  bay-teal-deep: "#072728"
  bay-teal-elevated: "#135052"
  terracotta-sun: "#D95D39"
  twilight-coral: "#F28F5E"
  safe-canopy: "#15803D"
  sun-ochre: "#B45309"
  burnt-vermilion: "#C2410C"
  alarm-crimson: "#B91C1C"
  kudineer-blue: "#0369A1"
  sea-salt: "#F4F7F6"
  limestone-paper: "#FFFFFF"
  mist-teal: "#E6EFED"
  coastal-hairline: "#CFDCD9"
  coastal-border-strong: "#A7BFBA"
  deep-teal-ink: "#0B2627"
  slate-teal-secondary: "#2F4F50"
  slate-teal-muted: "#4D6A6B"
  twilight-sea: "#071819"
  twilight-card: "#0D2527"
  twilight-muted: "#143436"
  twilight-ink: "#EFF6F5"
  twilight-ink-secondary: "#BDD5D2"
  twilight-ink-muted: "#8DB0AC"
typography:
  display:
    fontFamily: "'Atkinson Hyperlegible Next', 'Noto Sans Tamil', 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(3.75rem, 11vw, 4.75rem)"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.04em"
    fontFeature: '"tnum" 1'
  headline:
    fontFamily: "'Atkinson Hyperlegible Next', 'Noto Sans Tamil', 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "'Atkinson Hyperlegible Next', 'Noto Sans Tamil', 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Atkinson Hyperlegible Next', 'Noto Sans Tamil', 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "'Atkinson Hyperlegible Next', 'Noto Sans Tamil', 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 800
    lineHeight: 1.33
    letterSpacing: "0.05em"
rounded:
  control: "10px"
  tile: "12px"
  card: "14px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "16px"
  md: "24px"
  lg: "32px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.bay-teal}"
    textColor: "{colors.limestone-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "12px 20px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.bay-teal-elevated}"
  button-primary-dark:
    backgroundColor: "{colors.twilight-coral}"
    textColor: "{colors.twilight-sea}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "12px 20px"
    height: "48px"
  button-locate:
    backgroundColor: "{colors.sea-salt}"
    textColor: "{colors.bay-teal}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
    height: "46px"
  card-surface:
    backgroundColor: "{colors.limestone-paper}"
    textColor: "{colors.deep-teal-ink}"
    rounded: "{rounded.card}"
    padding: "24px"
  risk-badge-low:
    backgroundColor: "{colors.safe-canopy}"
    textColor: "{colors.limestone-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  risk-badge-moderate:
    backgroundColor: "{colors.sun-ochre}"
    textColor: "{colors.limestone-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  risk-badge-high:
    backgroundColor: "{colors.burnt-vermilion}"
    textColor: "{colors.limestone-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  risk-badge-extreme:
    backgroundColor: "{colors.alarm-crimson}"
    textColor: "{colors.limestone-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  input-field:
    backgroundColor: "{colors.mist-teal}"
    textColor: "{colors.deep-teal-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
    height: "48px"
  hourly-card:
    backgroundColor: "{colors.limestone-paper}"
    textColor: "{colors.deep-teal-ink}"
    rounded: "{rounded.tile}"
    padding: "10px"
    width: "86px"
    height: "118px"
  bottom-nav-tab-active:
    backgroundColor: "{colors.bay-teal}"
    textColor: "{colors.limestone-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "6px 8px"
    height: "52px"
---

# Design System: Chennai Heat Guard

## Overview

**Creative North Star: "Coastal Almanac"**

Chennai Heat Guard is a daylight-first coastal civic utility engineered for outdoor workers checking heat danger under direct Chennai sunlight. Rather than hiding metrics inside dark decorative weather cards, the interface opens on sunlit Sea-Salt paper (`#F4F7F6`) anchored by a deep Bay Teal (`#0B3B3C`) navigation shell and a solid, risk-coded thermal banner strip—putting high-contrast numerals, an interactive `06:00–22:00` Sun-Arc & Heat Curve, and plain-language safety steps immediately above the fold.

The system rejects glossy dark-mode weather widgets, mushy multi-stop card gradients, and ornamental glassmorphism. Every card sits on crisp `14px` Limestone paper separated by measured coastal hairlines, while dark mode (`Deep-Sea Twilight`) stays available as a composed night-shift alternative rather than the default glare-prone ground.

**Key Characteristics:**
- Daylight-first Sea-Salt (`#F4F7F6`) and Limestone (`#FFFFFF`) surfaces engineered for direct outdoor sunlight.
- Deep Bay Teal (`#0B3B3C`) structural chrome paired with warm Terracotta Sun (`#D95D39`) solar-path indicators.
- Signature interactive `06:00–22:00` Sun-Arc & Heat Curve embedded directly inside the Worker Home Hero Sheet.
- High-legibility `Atkinson Hyperlegible Next` paired seamlessly with `Noto Sans Tamil` across Latin and Tamil scripts.
- Unmistakable solid-color 4-step meteorological risk bands paired with explicit English/Tamil labels and line icons.

## Colors

The palette pairs calm coastal architectural neutrals and Bay Teal chrome with high-contrast meteorological status colors so thermal danger and solar timing read instantly in bright outdoor light.

### Primary
- **Bay Teal** (`#0B3B3C`): Structural anchor for the sticky top header, primary daylight buttons, active bottom-navigation pill, selected hourly tiles, and light-mode keyboard focus rings.
- **Bay Teal Deep** (`#072728`): Deep shadow and high-contrast border stop.
- **Bay Teal Elevated** (`#135052`): Hover state over Bay Teal actions.
- **Terracotta Sun** (`#D95D39`): Brand thermometer mark, solar elevation arc, midday peak sun band tint, and warm daylight accent.
- **Twilight Coral** (`#F28F5E`): High-visibility dark-mode primary action fill, active bottom-nav selection, dark-mode links, and focus halo over Deep-Sea Twilight surfaces.

### Secondary (Thermal Risk Spectrum)
- **Safe Canopy** (`#15803D`): Low heat risk (`< 32°C` Heat Index) for hero bands, badges, safe-window summaries, and Shade relief points.
- **Sun Ochre** (`#B45309`): Moderate heat risk (`32–36°C`) for caution hero bands, badges, and forecast bands.
- **Burnt Vermilion** (`#C2410C`): High heat risk (`36–41°C`) signaling regular shade breaks and elevated heat strain.
- **Alarm Crimson** (`#B91C1C`): Extreme heat risk (`> 41°C`) reserved strictly for critical heat-stroke thresholds, midday stop-work advisories, extreme-alert counters, and form errors.

### Tertiary (Relief & Data)
- **Kudineer Blue** (`#0369A1`): Drinking water relief points (Amma Kudineer stations), humidity icons, and dashed Air Temperature forecast lines (stepping to `#38BDF8` in dark mode).

### Neutral
- **Sea-Salt** (`#F4F7F6`): Default daylight page ground behind Limestone sheets.
- **Limestone Paper** (`#FFFFFF`): Crisp primary content sheets, hero body surface, and hourly tiles.
- **Mist Teal** (`#E6EFED`): Recessed containers, Sun-Arc backdrop, form fields, segmented toggles, and secondary button fills.
- **Coastal Hairline** (`#CFDCD9`) and **Coastal Border Strong** (`#A7BFBA`): Subtle architectural borders and dividers.
- **Deep Teal Ink** (`#0B2627`), **Slate Teal Secondary** (`#2F4F50`), and **Slate Teal Muted** (`#4D6A6B`): Daylight typography hierarchy.
- **Twilight Sea** (`#071819`), **Twilight Card** (`#0D2527`), and **Twilight Muted** (`#143436`): Composed Deep-Sea Twilight dark-mode surfaces with **Twilight Ink** (`#EFF6F5`), **Twilight Ink Secondary** (`#BDD5D2`), and **Twilight Ink Muted** (`#8DB0AC`).

### Named Rules

**The Daylight-First Rule.** Light mode on Sea-Salt (`#F4F7F6`) and Limestone (`#FFFFFF`) is the default initial surface because Chennai's outdoor workforce reads the app in bright daylight glare; Deep-Sea Twilight (`#071819`) is a composed secondary theme for evening or indoor review.

**The Thermal Signal Rule.** Thermal risk colors (`#15803D`, `#B45309`, `#C2410C`, `#B91C1C`) belong exclusively to heat risk bands, badges, timeline bars, and relief-point categories—never to decorative navigation chrome. Every risk state must pair color with an explicit English or Tamil label and a dedicated line icon.

## Typography

**Display, Body & Label Font:** `'Atkinson Hyperlegible Next', 'Noto Sans Tamil', 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (weights 400–800). Atkinson Hyperlegible Next distinguishes easily confused numerals and characters (`0`/`O`, `1`/`I`, `6`/`8`) under sunlit screen glare, while Noto Sans Tamil keeps Tamil script weight and rhythm balanced across bilingual switches.

### Hierarchy
- **Display (Hero Numeral)** (ExtraBold `800`, fluid `60px` to `76px` via `clamp(3.75rem, 11vw, 4.75rem)`, line-height `0.92`, tracking `-0.04em`, tabular numerals): Reserved exclusively for the primary Feels-Like Heat Index reading inside the Worker Home Hero Sheet.
- **Headline** (ExtraBold `800`, `24px` mobile / `30px` desktop, line-height `1.2`, tracking `-0.025em`): Page-level titles with balanced line wrapping (`text-wrap: balance`).
- **Title** (ExtraBold `800`, `18px`, line-height `1.35`, tracking `-0.01em`): Card headings, sheet headers, and zone labels.
- **Body** (Regular `400` to SemiBold `600`, `16px` floor scaling to `18px` via `html.large-text-mode`, line-height `1.55`): Plain-language safety advisories and guidance copy.
- **Label** (Bold `700` to ExtraBold `800`, `12px` to `14px`, line-height `1.33`, uppercase `0.05em` tracking for field eyebrows): Status pills, inline hero specs, buttons, and forecast timestamps.

### Named Rules

**The Tabular Metric Rule.** Every Heat Index value, air temperature, humidity percentage, coordinate, hour timestamp, and relief distance must render with tabular numerals (`font-variant-numeric: tabular-nums`) so scrubbing the Sun-Arc or refreshing live weather never shifts layout.

## Layout

Spacing follows an **8px base grid** (`8px`, `16px`, `24px`, `32px`, `48px`) inside a centered `1280px` maximum-width container with `12px` mobile / `24px` desktop horizontal padding and `calc(7.5rem + env(safe-area-inset-bottom))` bottom clearance above the fixed navigation dock.

- **Worker Home Hierarchy:** Full-width **Daylight Hero Sheet** at top (5-column numeral & guidance left + 7-column interactive Sun-Arc & Heat Curve right at `1024px+`), immediately followed by a 4-column **Field Essentials Strip** (`Safe window`, `Nearest water`, `Breaks today`, `Tree cover` — collapsing to 2×2 on mobile and 1-column below `380px` or in mobile Large Text mode), then a 7/5 asymmetric detail grid for the `06:00–22:00` hourly strip, 24h/48h/72h forecast, and Protective Guidance card.
- **Touch Target Floor:** `48px` minimum height on primary buttons, header icon triggers, and form inputs (`52px` on `BottomNav` items; `44px` minimum on inline links, language segments, and coarse-pointer slider hit tracks).

## Elevation & Depth

Coastal Almanac uses crisp architectural borders (`1px solid #CFDCD9`) paired with quiet ambient grounding in light mode and flat hairline stepping in dark mode.

### Shadow Vocabulary
- **Card Grounding (Light):** `0 1px 2px rgba(11, 59, 60, 0.05), 0 6px 18px -8px rgba(11, 59, 60, 0.09)` — Light separation for `.hg-card` sheets over Sea-Salt ground.
- **Card Top Sheen (Dark):** `0 1px 0 0 rgba(255, 255, 255, 0.04)` — Subtle edge definition on Twilight Card without dark drop-shadow mud.
- **Floating Overlay (Light / Dark):** `0 12px 30px -10px rgba(7, 39, 40, 0.24), 0 2px 8px -2px rgba(7, 39, 40, 0.1)` (light) and `0 14px 36px -8px rgba(0, 0, 0, 0.55)` (dark) — Reserved for floating map controls, popovers, and the docked `BottomNav`.
- **Focus Ring:** `2.5px solid #0B3B3C` (`#F28F5E` in dark mode) with `2px` offset across all focusable elements.

### Named Rules

**The Glass Boundary Rule.** Frosted glass (`backdrop-filter: blur(14px)` over `90–92%` opaque tint) is reserved strictly for elements floating over live maps (`BottomSheet`, `LayerControl`, `TimeSlider`, zoom controls) and the docked `BottomNav`. Content sheets and forms stay solid and opaque for outdoor glare legibility.

## Shapes

Sharper, cleaner coastal utility geometry replaces oversized rounded bubbles:
- **Controls & Buttons (`10px` radius):** Primary/secondary buttons, inputs, language segments, header actions, and active bottom-nav tabs.
- **Tiles & Inner Panels (`12px` radius):** `HourlyCard` tiles, Sun-Arc inset frame, safer/avoid window callouts, and Leaflet zoom controls.
- **Content Sheets (`14px` radius):** All `.hg-card` Limestone sheets, Hero Sheet container, and popovers.
- **Status Pills & Sliders (`9999px` full pill):** `RiskBadge`, live/offline chips, countdown pills, hourly risk bars, and range slider tracks/thumbs.

High Contrast mode (`html.high-contrast-mode`) enforces `2px` solid borders and high-contrast custom properties directly on `<html>` with zero CSS `filter`.

## Components

### Coastal Almanac Hero Sheet & Sun-Arc (`WorkerHome` + `SolarAlmanacArc`)
The signature daylight-first centerpiece combining immediate thermal status with solar progression.
- **Anatomy:** Solid full-width risk status band at top (`#0F5132` / `#B45309` / `#C2410C` / `#B91C1C`) carrying `RiskBadge`, location, timestamp, and `Refresh`; Limestone body pairing the `60px–76px` Atkinson Hyperlegible Feels-Like numeral + 3 inline border-divided specs (`Air Temp`, `Humidity`, `Street Est.`) + plain-language advice on the left with the interactive `06:00–22:00` **Sun-Arc & Heat Curve** (midday `12–16` peak band, Terracotta solar path + sun disc, Bay Teal thermal curve, clickable hour columns, and accessible range scrubber) on the right.

### Primary & Locate Buttons
- **Primary Button:** `10px` radius, `48px` min-height, Bay Teal (`#0B3B3C`) fill with Limestone (`#FFFFFF`) ExtraBold ink in light mode (inverting to Twilight Coral `#F28F5E` with `#071819` ink in dark mode).
- **Top-Bar Locate Action:** Sea-Salt (`#F4F7F6`) fill with Bay Teal (`#0B3B3C`) ink and Terracotta Sun (`#D95D39`) GPS icon over the Bay Teal header.

### Risk Badge & Hourly Risk Tile (`RiskBadge`, `HourlyCard`)
- **Risk Badge:** Full-pill semantic status chip pairing solid risk color with explicit English/தமிழ் label and Lucide line icon; adapts cleanly on top of the solid hero risk band (`onDarkHero`).
- **Hourly Card:** Stationary `86px × 118px` button hit box housing a `12px`-radius inner surface (`.hg-hourly-surface`) that lifts `-2px` only on hover-capable pointers (`@media (hover: hover)`), inverts to `--hg-action-bg` when selected, and renders an `8px` risk bar at bottom.

### Navigation (`Header` & `BottomNav`)
- **Sticky Header:** Deep Bay Teal (`#0B3B3C`) bar with Terracotta Sun (`#D95D39`) brand emblem, Live/Offline status pill, `44px` `EN`/`தமிழ்` toggle, `48px` utility triggers, and integrated zone dropdown + GPS locate row.
- **Docked Bottom Navigation:** Frosted-glass 5-column dock (`Home`, `Heat Map`, `CoolRoute`, `Relief Spots`, `Alerts & Rest` / `எச்சரிக்கை`) with `52px` targets, active `--hg-action-bg` pill, safe-area insets, and Alarm Crimson alert counter.

## Do's and Don'ts

### Do:
- **Do** default to Daylight-first Sea-Salt (`#F4F7F6`) and Limestone (`#FFFFFF`) surfaces so workers in direct sun never fight dark-mode glare.
- **Do** pair every thermal risk color (`#15803D`, `#B45309`, `#C2410C`, `#B91C1C`) with its explicit English/தமிழ் label and icon.
- **Do** use `Atkinson Hyperlegible Next` + `Noto Sans Tamil` with `tabular-nums` on every temperature, timestamp, coordinate, and distance.
- **Do** enforce `48px` primary / `44px` inline touch targets, `env(safe-area-inset-*)` spacing, and token-driven `html.high-contrast-mode` (never CSS `filter`).
- **Do** preserve calm opacity-only state cues and non-spinning loading indicators under `prefers-reduced-motion: reduce`.

### Don't:
- **Don't** return to dark-navy gradient cards, `blur-3xl` glow blobs, or decorative glassmorphism on static content sheets.
- **Don't** use risk hues (`#15803D`, `#B45309`, `#C2410C`, `#B91C1C`) for decorative navigation buttons or brand ornament.
- **Don't** duplicate hero metrics (Air Temp, Humidity) into separate redundant cards right below the Hero Sheet.
- **Don't** hard-code light-mode hexes on dark SVG labels or bypass `--hg-*` semantic tokens.
- **Don't** ship untranslated English forecast labels or official GCC endorsement/enforcement claims in worker copy.
