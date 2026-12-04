# LAST SANCTUARY: REBIRTH

**LAST SANCTUARY: REBIRTH** is a browser-based 3D open-world zombie survival RPG built with **React**, **TypeScript**, **Three.js**, and **Tailwind CSS**. Set across a procedural and Real-Earth-indexed landscape, players survive an evolving outbreak, fortify the multi-structure Player Compound (**The Aurelion** & **The Nexus**), explore **38 multi-floor landmarks**, traverse **37 biomes**, study **35 wildlife species**, drive vehicles, and travel aboard a **6-line AI-operated railway network**.

---

## Technology Stack

- **UI & State:** React `19.0.1`, React DOM `19.0.1`, TypeScript `7.0.2`, Tailwind CSS `4.3.3`, Motion `12.23.24`, Lucide Icons `0.546.0`, D3 `7.9.2`
- **3D Engine & Rendering:** Three.js `0.187.0` (`WebGLRenderer`, custom `GraphicsManager` quality tiers, post-processing, dynamic day/night & weather, LOD & chunk streaming)
- **Build & PWA:** Vite `8.3.0`, `@vitejs/plugin-react` `6.1.1`, `vite-plugin-pwa` `2.0.0` (Workbox offline asset caching & installable manifest)
- **Server / Environment Support:** `@google/genai` `2.4.0`, `express` `4.21.2`, `tsx` `4.21.0`

---

## Active Application Entry Chain

The active web application builds and runs from the repository root:

```text
index.html
  └─ <div id="root"></div> + <script type="module" src="/src/main.tsx">
       └─ src/main.tsx (PWA registerSW + ErrorBoundary + src/index.css)
            └─ src/App.tsx
                 ├─ src/components/* (MainMenu, HUD, 45+ interactive modals & terminals)
                 └─ src/engine/GameEngine.ts (Three.js world, player, AI, physics, persistence)
```

> **Note on stored reference assets:** Historical screenshots, reference folders, and markdown notes inside `public/assets/` and root `*.md`/`*.txt` reports are preserved as project documentation/reference material and are not loaded as runtime entry points.

---

## Implemented Gameplay Systems

- **Story Campaign (`src/data/lastSanctuaryCampaign.ts`):** Canonical **20-day / 200-mission** (`10` missions per day) **LAST SANCTUARY: REBIRTH** campaign featuring an interactive Prologue, companion roles (`Explorer`, `Doctor`, `Saviour`, `Armoury & Tactical`), cinematic sequences (`CinematicOverlay`), ORION-9, Crystal 6 resonance, 3 branching endings (*Rebirth of Oakridge & Aurelion*, *The Continental Lifeline*, *Horizon Signal Expedition*), and permanent Free Exploration after Mission 200.
- **Game Modes & Difficulty (`src/components/MainMenu.tsx`):**
  - Story Campaign (`story`)
  - Open-World Survival Sandbox (`survival`)
  - Creative Builder (`creative`)
  - Configurable Sandbox settings (`lootMultiplier`, `zombieDensity`, `dayLengthMultiplier`, `weatherIntensity`, `friendlyFire`, `permadeath`, `infinitePower`)
- **Player Sanctuary Compound (`src/engine/aurelion/`, `src/engine/nexus/`, `src/engine/prologue/`):**
  - **The Aurelion:** 9-level flagship residence and command tower (`B2` Infrastructure, `B1` Private Operations & Railway Level, `F1`–`F6` interiors, and `F7` open rooftop crown) with interactive elevators, cinema/documents, and Crystal 6 systems.
  - **The Nexus:** 8-floor Grand Railway Intelligence, Compound Surveillance & Outbreak Headquarters (`liftA`/`liftB` dual elevators, 15 Floor-1 zones, departmental floors, and 189 screen slots).
  - **Perimeter Defense & Utilities:** 5 compound gates, Security Garage, farm/water systems, and **20 automated perimeter turrets** targeting hostiles.
- **38 Explorable Multi-Floor Landmarks (`src/engine/landmarks/LandmarkCatalog.ts`):** Procedural multi-storey facilities across medical, military, industrial, civic, and research sectors with keycard locks, power/water links, hazards, lootable interactables, infected encounters, and survivor rescues.
- **37 Biomes & Chunk Streaming (`src/engine/world/BiomeGenerator.ts`, `ChunkManager.ts`, `LODManager.ts`):** Forest, grassland, urban ruins, settlement, wetland, desert, snow/glacial, volcanic, cavern, and dinosaur biomes with dynamic terrain, roads, vegetation, and POIs.
- **35 Wildlife Species & Ecosystem AI (`src/engine/WildlifeManager.ts`):** Mammals, birds, dinosaurs, aquatic creatures, reptiles, amphibians, insects, and rare species with hunger, thirst, herding, predator-prey hunting, reproduction, evolutionary traits, bio-scanning, and companion taming.
- **Infected & Combat Systems (`src/engine/ZombieManager.ts`, `src/engine/combat/`):** Day/night threat scaling, Blood Moon horde events, melee/ranged combat, weapon mods, floating damage numbers, and turret defenses.
- **AI-Operated 6-Line Railway Network (`src/engine/world/AITrainManager.ts`, `MegaStationArchitecture.ts`, `RailwayNPCManager.ts`):** Shared multi-level Mega-Station and 6 regional lines (`F1`, `F2`, `F3`, `B1`, `B2`, `B3`) with persistent railway NPCs, multilingual announcements, ticket booking, and live dispatch terminals. Trains run under **100% autonomous AI control**; players board passenger coaches, move through carriages, and ride in the locomotive cab observer seat.
- **Real-Earth Projection & OSM Integration (`src/engine/geo/`):** Selectable real-world starting regions (`EarthProjection.ts`, `RealWorldCities.ts`, `RealEarthDataset.ts`), optional Overpass OSM building/feature fetching (`OsmTileFetcher.ts`), and Web Worker terrain generation (`terrain.worker.ts`).
- **Global Outbreak & Media Network (`src/engine/world/GlobalOutbreakSimulator.ts`, `src/engine/media/`):** Real-time biome/region outbreak telemetry (`GlobalOutbreakDashboard`) plus broadcast channels, media towers, reporter NPCs, and in-world live screens (`GlobalMediaDashboard`).
- **Crafting, Building, Farming, Fishing & Vehicles:** `39` items, `27` crafting recipes, `36` placeable structures, drivable vehicles, fishing mini-game, storage chests/fridges, and repair/upgrade stations.
- **Persistence, Controls & Accessibility:**
  - Local multi-slot IndexedDB saves with automatic recovery and JSON export/import (`src/utils/storage.ts`).
  - Keyboard/Mouse (customizable keybinds), Mobile Dual-Joystick Touch HUD (`MobileControls.tsx`), and Gamepad support (`useGamepad.ts`).

---

## Running & Building Locally

### Prerequisites
- Node.js `20+` (with `npm`)

### Launch Development Server
```bash
npm install
npm run dev
```
The Vite development server listens on **http://localhost:3000** (`vite --port=3000 --host=0.0.0.0`).

### TypeScript Validation & Production Build
```bash
npm run lint      # Runs tsc --noEmit across src/
npm run build     # Builds production bundle and PWA precache into dist/
npm run preview   # Serves the production build locally
```

### Verification Scripts
```bash
npm run validate:global-outbreak   # Validates GlobalOutbreakSimulator integration
npm run validate:compound          # Legacy regex check against early compound files
```

---

## Implementation Status & Known Limitations

### Implemented (Verified in Active `src/` Codebase)
- Complete 3D survival loop, HUD, menus, inventory, crafting, building, combat, vehicles, fishing, and save slots.
- 20-day / 200-mission `LAST SANCTUARY: REBIRTH` campaign, branching endings, Prologue cinematics, and companion interactions.
- Player Compound with The Aurelion, The Nexus, perimeter gates, and 20 automated turrets.
- 38 multi-floor landmarks, 37 biomes, 35 wildlife species, AI 6-line railway + Mega-Station, Global Outbreak simulator, and Global Media network.
- PWA service worker & manifest (`vite-plugin-pwa`) for offline asset caching.

### Known Limitations & Clarifications
- **Client-Side Persistence & Simulation:** Player progress, saves, leaderboard entries, and world states are stored locally in the browser (`IndexedDB` / `localStorage`) with JSON export/import rather than a remote multiplayer backend.
- **Procedural & Streamed Geometry:** World buildings, landmarks, vehicles, and creatures use procedural Three.js geometry/textures and optional client-side OpenStreetMap fetches rather than pre-baked photogrammetry assets.
- **Autonomous Railway Control:** All 6 train lines are operated exclusively by `AITrainManager`; the locomotive cab provides an observer/passenger viewpoint rather than manual train throttling.
- **Device Requirements:** 3D WebGL performance, shadow resolution, and active chunk count depend on client GPU/browser WebGL support (`GraphicsManager` presets allow scaling down on mobile or integrated GPUs).
- **Legacy Compound Validator:** `npm run validate:compound` (`scripts/validate-compound.mjs`) still asserts pre-Aurelion/Nexus compound string patterns from an earlier architecture revision and reports partial legacy mismatches despite active gameplay working normally.
