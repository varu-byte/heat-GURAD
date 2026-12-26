# Surface Brief: Worker Home (`/`)

- **Scope:** Worker Home (`src/components/worker/WorkerHome.tsx`) and shared Worker App shell (`Header`, `BottomNav`, `Card`, `HourlyCard`, `RiskBadge`, `src/index.css`, `src/theme/tokens.ts`)
- **Mode:** Operate
- **Audience:** Outdoor workers in Chennai checking heat risk mid-shift in bright daylight (English & தமிழ்)
- **Job:** Read current Feels-Like heat danger, see where the day's heat and sun stand across `06:00–22:00`, and take immediate protective action (shade, water, break log)

## Direction contract

- **THESIS:** Replace the dark-navy weather-card dashboard with a sunlit **Coastal Almanac** civic utility engineered for Chennai daylight — placing an interactive `06:00–22:00` Sun-Arc & Thermal Risk Curve directly inside the hero readout so workers grasp live heat risk, midday peak danger, and evening cool-down in one glance.
- **OWN-WORLD:** Sunlit Sea-Salt canvas (`#F4F7F6`), crisp Limestone cards (`#FFFFFF`), Mist Teal recessed bands (`#E6EFED`), deep Bay Teal (`#0B3B3C`) navigation & primary chrome paired with Terracotta Sun (`#D95D39`) warm solar accent, Atkinson Hyperlegible Next + Noto Sans Tamil typography, clean hairline borders (`#CFDCD9`, `14px` cards / `10px` controls), and a re-composed Deep-Sea Twilight dark mode (`#071819` → `#0D2527`) when toggled.
- **STORY:** An outdoor worker opens the PWA in direct sunlight, immediately sees their live Feels-Like temperature and risk level anchored to the sun's live position on the `06:00–22:00` arc, taps or scrubs any hour to inspect safer windows, and jumps in one tap to nearest water/shade or break logging.
- **FIRST VIEWPORT:** Compact Bay Teal top chrome (brand, live indicator, `EN`/`தமிழ்`, location dropdown + GPS trigger), opening directly into a sunlit Limestone Hero Sheet: top risk-coded thermal header bar, left column displaying the oversized `64px` Atkinson Hyperlegible Feels-Like numeral + Air Temp / Humidity inline specs + plain-language safety directive, and right/lower interactive `06:00–22:00` Sun-Arc & Heat Curve with live sun dot, midday danger band (`12:00–16:00`), and clickable hour nodes; docked bottom navigation bar below.
- **FORM:** Coastal Almanac (user-chosen replacement direction), seed: none (unavailable).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
