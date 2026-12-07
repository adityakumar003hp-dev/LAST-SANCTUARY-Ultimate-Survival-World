import React, { useState } from 'react';
import {
  ArrowRight,
  Compass,
  Cpu,
  Globe,
  HardDrive,
  Layers,
  Radio,
  Shield,
  Sparkles,
  Wrench,
} from 'lucide-react';
import bannerCommandVista from '../assets/images/banner_command_vista_1796663178713.jpg';
import showcaseBiomesWorld from '../assets/images/showcase_biomes_world_1796664135666.jpg';
import showcaseRailwayExpress from '../assets/images/showcase_railway_express_1796664136035.jpg';
import showcaseOrion9Complex from '../assets/images/showcase_orion9_complex_1796664136330.jpg';
import { soundEngine } from '../utils/audio';

interface LandingShowcaseSectionsProps {
  onStartStory: () => void;
  onStartSandbox: () => void;
  onOpenCompendium?: () => void;
  onOpenControls: () => void;
}

interface WorldPillar {
  id: 'biomes' | 'campaign' | 'orion9' | 'railway';
  index: string;
  tabLabel: string;
  kicker: string;
  title: string;
  summary: string;
  image: string;
  imageAlt: string;
  metrics: Array<{ label: string; value: string }>;
  highlights: string[];
  actionLabel: string;
  actionType: 'compendium' | 'story' | 'sandbox' | 'controls';
}

const WORLD_PILLARS: WorldPillar[] = [
  {
    id: 'biomes',
    index: '01',
    tabLabel: '37 Earth Biomes',
    kicker: 'World Geography · WGS-84 Coordinates',
    title: 'Thirty-Seven Biomes Mapped to Real Earth Regions',
    summary:
      'Deploy into selectable real-world coordinates or procedurally blended frontiers spanning coastal ruins, alpine ridges, volcanic ashlands, deep caverns, and prehistoric habitats.',
    image: showcaseBiomesWorld,
    imageAlt: 'Misty conifer mountains and coastal ruins glowing at twilight',
    metrics: [
      { label: 'Distinct Biomes', value: '37' },
      { label: 'Wildlife Species', value: '35' },
      { label: 'Crafted Items', value: '39' },
    ],
    highlights: [
      'Dynamic predator-prey ecosystems with herding, taming, and Bio-Scanner telemetry.',
      'Optional Overpass OpenStreetMap geographic blending over Web Worker terrain streams.',
      'Seamless daylight, storm cycles, rain, snow, sandstorms, and spore anomalies.',
    ],
    actionLabel: 'Open Biomes & Wildlife Codex',
    actionType: 'compendium',
  },
  {
    id: 'campaign',
    index: '02',
    tabLabel: '20-Day Chronicle',
    kicker: 'Campaign Architecture · Compound Defense',
    title: 'The Aurelion, The Nexus & Two Hundred Missions',
    summary:
      'Hold humanity’s fortified stronghold across a 20-day narrative arc featuring interactive Prologue cinematics, specialist squads, three branching endings, and permanent Free Exploration.',
    image: bannerCommandVista,
    imageAlt: 'The Aurelion sanctuary architectural compound courtyard under golden sunset light',
    metrics: [
      { label: 'Story Missions', value: '200' },
      { label: 'Aurelion Levels', value: 'B2–F7' },
      { label: 'Perimeter Turrets', value: '20' },
    ],
    highlights: [
      'Nine-level Aurelion palace paired with the eight-floor Nexus HQ and 189 surveillance feeds.',
      'Manage solar and diesel microgrids, clean water purification, five gates, and cold storage.',
      'Configure difficulty, loot yield, horde density, and permadeath rules in Sandbox mode.',
    ],
    actionLabel: 'Begin Story Campaign',
    actionType: 'story',
  },
  {
    id: 'orion9',
    index: '03',
    tabLabel: 'ORION-9 Complex',
    kicker: 'Sector (220, -90) · Explorable Facilities',
    title: 'Thirty-Eight Multi-Floor Landmarks & Crystal Telemetry',
    summary:
      'Infiltrate full interior buildings across ORION-9 and 37 sister landmarks featuring airlock decontamination, command briefing rooms, server decks, and vehicle service bays.',
    image: showcaseOrion9Complex,
    imageAlt: 'ORION-9 expedition courtyard with radar mast, trucks, and illuminated crystal pillars',
    metrics: [
      { label: 'Authored Landmarks', value: '38' },
      { label: 'ORION-9 Specialists', value: '12 + 1' },
      { label: 'Telemetry Pillars', value: '5' },
    ],
    highlights: [
      'Explore four interconnected ORION-9 buildings including Command Briefing and Vehicle Bay.',
      'Interact with working briefing terminals, airlocks, keycard locks, and crystal monitors.',
      'Recover outer crystal fragments tied directly to Crystal 6 resonance and campaign progression.',
    ],
    actionLabel: 'Enter World Sandbox',
    actionType: 'sandbox',
  },
  {
    id: 'railway',
    index: '04',
    tabLabel: 'AI Rail Network',
    kicker: 'Central Mega-Station · Six Regional Lines',
    title: 'Autonomous Express Services Across Six Frontier Lines',
    summary:
      'Visit the three-floor, eight-platform Mega-Station populated by 72 persistent travelers, inspect live schedules, board moving carriages, and ride in the locomotive observer seat.',
    image: showcaseRailwayExpress,
    imageAlt: 'Armored silver express train crossing a towering mountain concrete viaduct at dusk',
    metrics: [
      { label: 'AI Train Lines', value: '6' },
      { label: 'Mega-Station Platforms', value: '8' },
      { label: 'Station Personnel', value: '72' },
    ],
    highlights: [
      'Operating regional corridors F1–F3 and B1–B3 with automated station dispatch announcements.',
      'Walk freely through connected passenger, dining, sleeper, and observation railcars.',
      'Combine rail transit with drivable recovery trucks, SUVs, boats, and field repair tools.',
    ],
    actionLabel: 'View Controls & Railway Keys',
    actionType: 'controls',
  },
];

interface GraphicsTierSpec {
  id: 'performance' | 'balanced' | 'quality' | 'ultra_5x' | 'absolute_realism';
  label: string;
  classification: string;
  renderScale: string;
  shadows: string;
  filtering: string;
  chunkRadius: string;
  notes: string;
}

const GRAPHICS_TIERS: GraphicsTierSpec[] = [
  {
    id: 'performance',
    label: 'Smooth Performance',
    classification: 'Zero-Lag Boost',
    renderScale: '1.0x Native',
    shadows: 'Soft Baked / Minimal',
    filtering: '2x Anisotropic',
    chunkRadius: '1-Chunk Stream',
    notes: 'Prioritizes ultra-steady frame pacing on integrated mobile GPUs and ultrabooks.',
  },
  {
    id: 'balanced',
    label: '4K Cinema Balanced',
    classification: 'Recommended Default',
    renderScale: 'Up to 1.35x',
    shadows: '1024px PCF Soft',
    filtering: '4x Anisotropic',
    chunkRadius: '2-Chunk Stream',
    notes: 'Crisp terrain relief and directional sun shadows tuned for everyday 60 FPS web play.',
  },
  {
    id: 'quality',
    label: 'High Ultra 4K',
    classification: 'Ultra 4K Detail',
    renderScale: 'Up to 1.65x',
    shadows: '1024px PCF + HDR Bloom',
    filtering: '8x Anisotropic',
    chunkRadius: '3-Chunk Stream',
    notes: 'Adds atmospheric bloom, denser foliage instancing, and deeper landmark sightlines.',
  },
  {
    id: 'ultra_5x',
    label: 'Ultra Realistic 5x',
    classification: 'High Fidelity',
    renderScale: 'Up to 2.0x HiDPI',
    shadows: '1024px High-Precision',
    filtering: '8x Anisotropic',
    chunkRadius: '3-Chunk Stream',
    notes: 'Full supersampled materials, specular surface definition, and crystal light scatter.',
  },
  {
    id: 'absolute_realism',
    label: 'Absolute Realism',
    classification: 'Flagship Hardware Tier',
    renderScale: 'Up to 2.0x Uncapped',
    shadows: '1024px Max Contrast',
    filtering: '16x Anisotropic',
    chunkRadius: '5-Chunk Horizon',
    notes: 'Maximum horizon distance, dynamic twilight lighting, and hardware WebGL realism.',
  },
];

export const LandingShowcaseSections: React.FC<LandingShowcaseSectionsProps> = ({
  onStartStory,
  onStartSandbox,
  onOpenCompendium,
  onOpenControls,
}) => {
  const [activePillarId, setActivePillarId] = useState<WorldPillar['id']>('biomes');
  const [activeTierId, setActiveTierId] = useState<GraphicsTierSpec['id']>('quality');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activePillar = WORLD_PILLARS.find((p) => p.id === activePillarId) ?? WORLD_PILLARS[0];
  const activeTier = GRAPHICS_TIERS.find((t) => t.id === activeTierId) ?? GRAPHICS_TIERS[2];

  const handlePillarAction = (actionType: WorldPillar['actionType']) => {
    soundEngine.playUIClick();
    if (actionType === 'compendium' && onOpenCompendium) {
      onOpenCompendium();
    } else if (actionType === 'story') {
      onStartStory();
    } else if (actionType === 'sandbox') {
      onStartSandbox();
    } else {
      onOpenControls();
    }
  };

  return (
    <div id="world-dossier" className="mt-14 sm:mt-20 flex flex-col gap-16 sm:gap-20">
      {/* SECTION 01: INTERACTIVE SANCTUARY WORLD EXPLORER */}
      <section aria-labelledby="dossier-explorer-heading" className="w-full">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-white/10 pb-5">
          <div>
            <div className="text-xs font-mono text-[#e5b963] tracking-wider">
              01 · World Architecture
            </div>
            <h2
              id="dossier-explorer-heading"
              className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Four Pillars of the Rebirth Frontier
            </h2>
          </div>

          {/* Interactive Tab Switcher */}
          <div
            role="tablist"
            aria-label="Sanctuary world systems"
            className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#06090f]/80 p-1"
          >
            {WORLD_PILLARS.map((pillar) => {
              const selected = pillar.id === activePillar.id;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    soundEngine.playUIClick();
                    setActivePillarId(pillar.id);
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-[#e5b963] text-[#090b10] font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="font-mono text-[11px] opacity-75 mr-1.5">{pillar.index}</span>
                  <span>{pillar.tabLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Asymmetric 12-Col Visual & Spec Stage */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 lsr-obsidian-glass lsr-corner-accent relative overflow-hidden rounded-2xl min-h-[260px] sm:min-h-[360px]">
            {!failedImages[activePillar.id] ? (
              <img
                src={activePillar.image}
                alt={activePillar.imageAlt}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [activePillar.id]: true }))
                }
                className="h-full w-full object-cover transition-opacity duration-300"
              />
            ) : (
              <div className="flex h-full min-h-[300px] w-full items-center justify-center bg-gradient-to-br from-[#0e1524] via-[#06090f] to-[#1a1409]">
                <Compass className="h-12 w-12 text-[#e5b963]/70" />
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#04060a]/95 via-[#04060a]/30 to-transparent"
            />
            <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-[#f4d58d]">{activePillar.kicker}</div>
                <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                  {activePillar.title}
                </h3>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 lsr-obsidian-glass flex flex-col justify-between gap-5 rounded-2xl p-6">
            <div>
              <p className="text-sm text-slate-300 leading-relaxed">{activePillar.summary}</p>

              {/* Key Quantitative Specs */}
              <div className="mt-5 grid grid-cols-3 gap-3 border-y border-white/10 py-4 tabular-nums">
                {activePillar.metrics.map((metric) => (
                  <div key={metric.label}>
                    <div className="font-display text-lg sm:text-xl font-bold text-[#f4d58d]">
                      {metric.value}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{metric.label}</div>
                  </div>
                ))}
              </div>

              <ul className="mt-5 flex flex-col gap-3 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                {activePillar.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#e5b963] shrink-0"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handlePillarAction(activePillar.actionType)}
              className="lsr-cta-gold flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs sm:text-sm font-display font-bold tracking-wide cursor-pointer"
            >
              <span>{activePillar.actionLabel}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 02: WEBGL RENDERING & OPTIMIZATION ARCHITECTURE */}
      <section aria-labelledby="engine-tiers-heading" className="w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-xs font-mono text-[#e5b963] tracking-wider">
              02 · Graphics &amp; Stability Engine
            </div>
            <h2
              id="engine-tiers-heading"
              className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Adaptive Five-Tier WebGL Pipeline
            </h2>
          </div>
          <p className="max-w-md text-xs sm:text-sm text-slate-400">
            Select a preset below to inspect how terrain chunk streaming, resolution scaling, and lighting adapt to desktop or mobile hardware.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Tier Selector Column */}
          <div className="lg:col-span-5 flex flex-col gap-2">
            {GRAPHICS_TIERS.map((tier, idx) => {
              const isSelected = tier.id === activeTier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    setActiveTierId(tier.id);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#e5b963] bg-[#e5b963]/12 text-white shadow-[0_12px_30px_-14px_rgba(229,185,99,0.4)]'
                      : 'border-white/10 bg-[#080c14]/75 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[#e5b963] tabular-nums">
                        0{idx + 1}
                      </span>
                      <span className="font-display text-sm font-bold truncate">
                        {tier.label}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {tier.classification}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#f4d58d] tabular-nums whitespace-nowrap shrink-0">
                    {tier.renderScale}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Live Technical Specification Inspector */}
          <div className="lg:col-span-7 lsr-obsidian-glass flex flex-col justify-between rounded-2xl p-6 sm:p-7">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 pb-4">
                <div>
                  <span className="text-xs font-mono text-[#e5b963]">
                    {activeTier.classification}
                  </span>
                  <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
                    {activeTier.label}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300">
                  <Cpu className="h-3.5 w-3.5 text-[#e5b963]" />
                  <span>Hardware-Scaled Three.js Renderer</span>
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
                <div className="rounded-xl border border-white/10 bg-[#06090f]/75 p-3.5">
                  <div className="text-[11px] text-slate-400">Pixel Ratio</div>
                  <div className="mt-1 font-display text-sm font-bold text-white">
                    {activeTier.renderScale}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#06090f]/75 p-3.5">
                  <div className="text-[11px] text-slate-400">Shadow Maps</div>
                  <div className="mt-1 font-display text-sm font-bold text-[#f4d58d]">
                    {activeTier.shadows}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#06090f]/75 p-3.5">
                  <div className="text-[11px] text-slate-400">Texture Filtering</div>
                  <div className="mt-1 font-display text-sm font-bold text-white">
                    {activeTier.filtering}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#06090f]/75 p-3.5">
                  <div className="text-[11px] text-slate-400">World Horizon</div>
                  <div className="mt-1 font-display text-sm font-bold text-emerald-400">
                    {activeTier.chunkRadius}
                  </div>
                </div>
              </div>

              <p className="mt-5 text-sm text-slate-300 leading-relaxed">{activeTier.notes}</p>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-400">
              <span>Switch quality live inside the pause menu or Graphics Manager at any moment.</span>
              <a
                href="/guide.html"
                className="font-semibold text-[#f4d58d] hover:text-white transition-colors whitespace-nowrap"
              >
                Read Optimization Guide →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 03: ASYMMETRIC ARCHITECTURAL CAPABILITIES BENTO */}
      <section aria-labelledby="systems-bento-heading" className="w-full">
        <div className="border-b border-white/10 pb-4">
          <div className="text-xs font-mono text-[#e5b963] tracking-wider">
            03 · Interconnected Simulation Systems
          </div>
          <h2
            id="systems-bento-heading"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Built for Deep Open-World Persistence
          </h2>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-4">
          <article className="md:col-span-7 lsr-obsidian-glass rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[#e5b963]">D3 Telemetry &amp; Broadcasts</div>
                <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
                  Global Outbreak &amp; Media Network
                </h3>
              </div>
              <Radio className="h-5 w-5 text-[#e5b963] shrink-0" />
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Monitor continental contagion curves inside the D3 Outbreak Tracker while tuning into live Global Media Network broadcast towers, field reporters, and emergency ham radio bounties (`[` and `Y`).
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-400 pt-1">
              <span>Regional Contagion Curves</span>
              <span aria-hidden="true">·</span>
              <span>Live Media Towers</span>
              <span aria-hidden="true">·</span>
              <span>Emergency Ham Radio</span>
            </div>
          </article>

          <article className="md:col-span-5 lsr-obsidian-glass rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-sky-400">Workshop &amp; Fortification</div>
                <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
                  27 Recipes &amp; 36 Structures
                </h3>
              </div>
              <Wrench className="h-5 w-5 text-sky-400 shrink-0" />
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Construct fortified perimeter walls, watchtowers, workbenches, and automated defenses while crafting weapons, optics, medical kits, and repair gear (`B` and `K`).
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-400 pt-1">
              <span>Blueprint Rotation</span>
              <span aria-hidden="true">·</span>
              <span>39 Unique Items</span>
            </div>
          </article>

          <article className="md:col-span-5 lsr-obsidian-glass rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-emerald-400">Offline &amp; Backup Ready</div>
                <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
                  Multi-Slot IndexedDB Saves
                </h3>
              </div>
              <HardDrive className="h-5 w-5 text-emerald-400 shrink-0" />
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Every discovered ORION-9 room, unlocked airlock, train checkpoint, and fortified base persists locally with PWA offline caching and portable JSON save export/import.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-400 pt-1">
              <span>JSON Backup Export</span>
              <span aria-hidden="true">·</span>
              <span>PWA Offline Support</span>
            </div>
          </article>

          <article className="md:col-span-7 lsr-obsidian-glass rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[#f4d58d]">Desktop · Mobile · Controller</div>
                <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
                  Unified Cross-Device Control &amp; Photo Mode
                </h3>
              </div>
              <Layers className="h-5 w-5 text-[#f4d58d] shrink-0" />
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Play fluidly with Keyboard &amp; Mouse, adaptive Mobile Dual-Joystick touch controls, or a Gamepad Controller. Press <span className="font-mono text-[#f4d58d]">P</span> anytime to frame clean HUD-free PNG screenshots.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-400 pt-1">
              <span>Gamepad Support</span>
              <span aria-hidden="true">·</span>
              <span>Touch Dual-Joysticks</span>
              <span aria-hidden="true">·</span>
              <span>HUD-Free Photo Mode</span>
            </div>
          </article>
        </div>
      </section>

      {/* SECTION 04: CLOSING EDITORIAL DEPLOYMENT BAND */}
      <section className="lsr-obsidian-glass lsr-corner-accent rounded-2xl p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 text-xs font-mono text-[#e5b963]">
            <Globe className="h-3.5 w-3.5" />
            <span>Instant Browser WebGL Deployment · Zero Downloads Required</span>
          </div>
          <h2
            className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Enter the Sanctuary &amp; Shape Day Twenty
          </h2>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            Begin the 200-mission campaign with the Prologue cinematics or customize an Open-World Survival Sandbox with your chosen Earth coordinates.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onStartStory();
            }}
            className="lsr-cta-gold inline-flex items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-sm font-display font-bold tracking-wide cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4 text-[#090b10]" />
            <span>Start Story Campaign</span>
          </button>
          <a
            href="/guide.html"
            className="lsr-btn-obsidian inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold whitespace-nowrap"
          >
            <Shield className="h-4 w-4 text-[#e5b963]" />
            <span>Survival Manual</span>
          </a>
        </div>
      </section>
    </div>
  );
};
