---
name: Chennai Heat Guard Android — Banyan Canopy
platform: android
description: Native Android Material 3 design system with drenched edge-to-edge thermal hero fields, sunlit Sage Mist tonal surfaces, Deep Forest Moss primary chrome, Citrus Sun accents, and a Vertical Thermal Column Chart with 36°C/41°C threshold lines.
colors:
  forest-moss: "#163B28"
  forest-moss-elevated: "#1F5137"
  canopy-lichen: "#8FD8AE"
  citrus-sun: "#D98200"
  citrus-gold: "#F5B73B"
  sage-ground: "#F3F7F2"
  ivory-sheet: "#FCFDFB"
  leaf-container: "#E4EDE2"
  leaf-container-high: "#D7E4D4"
  bark-ink: "#111C15"
  night-canopy: "#0B1610"
  night-sheet: "#132219"
  night-container: "#1B2E23"
  thermal-low-field: "#145A32"
  thermal-moderate-field: "#9C5700"
  thermal-high-field: "#B83B0B"
  thermal-extreme-field: "#A61B1B"
---

# Design System: Chennai Heat Guard (Native Android — Banyan Canopy)

## Creative North Star
**Banyan Canopy** is a native Android **Material 3** visual world created specifically for Chennai's outdoor workers on phones—distinct from the web app's Coastal Almanac palette. Instead of wrapping heat status inside a white card under a dark bar, the **entire upper third of the phone flows edge-to-edge in the live thermal risk hue**, transitioning via a `28dp` curved **Sage Mist (`#F3F7F2`)** sheet into tonal Material 3 cards, a single **Extended Floating Action Button**, and the signature **Hourly Heat Columns** chart crossed by dashed `36°C` and `41°C` safety thresholds.

## Color Roles (Material 3 Tonal Ladder)
- **Primary:** Deep Forest Moss (`#163B28` daylight / `#8FD8AE` Canopy Lichen in Night Canopy dark mode).
- **Accent:** Citrus Sun (`#D98200`) for primary directional CTAs on Forest Moss hero cards (`Get Directions`, `I Took a Break (15m)`).
- **Surfaces:** Sage Mist ground (`#F3F7F2`), Crisp Ivory sheet (`#FCFDFB`), Leaf Container (`#E4EDE2`), Leaf Container High (`#D7E4D4`).
- **Drenched Thermal Header Fields:** Low `#145A32`, Moderate `#9C5700`, High `#B83B0B`, Extreme `#A61B1B` (always paired with explicit English/தமிழ் `BanyanRiskPill` and icon).

## Signature Component
- **`ThermalColumnChart` (`06:00–22:00`):** 17 rounded vertical thermal bars drawn on native Compose `Canvas` with tap/drag hour scrubbing, active-bar crown dot, and dashed `36°C` (High) & `41°C` (Extreme) threshold lines with Y-aligned labels.

## Native Android Guarantees
- Edge-to-edge system bars (`enableEdgeToEdge`) with `statusBarsPadding()` and `Scaffold` bottom inset padding.
- Minimum `48dp` touch targets across all pills, buttons, filter chips, switches, and `NavigationBar` items (`44dp` compact translucent top utility pills).
- First-class **Night Canopy** dark theme, **Sunlight High Contrast**, and **Large Text** scaling via `LocalDensity`.
