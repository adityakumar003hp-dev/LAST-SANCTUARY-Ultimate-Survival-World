import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  FolderOpen,
  HelpCircle,
  Shield,
  Award,
  Sparkles,
  X,
  Trash2,
  AlertTriangle,
  Database,
  Download,
  Upload,
  BookMarked,
  Sliders,
  Trophy,
  Globe,
  Lock,
  ArrowRight,
  Compass,
  ChevronDown,
  Edit3,
  UserCheck,
} from 'lucide-react';
import { Difficulty, EarthOriginConfig, GameMode, SandboxSettings, SaveSlotMetadata } from '../types/game';
import { AuthUser, SurvivorProfileData } from '../types/auth';
import type { ProfileTabId } from './SurvivorProfileModal';
import { REAL_WORLD_START_REGIONS, EarthProjection } from '../engine/geo/EarthProjection';
import {
  getAllSaveSlots,
  deleteSaveSlot,
  downloadSaveSlotJson,
  validateAndImportSaveJson,
  renameSaveSlot,
} from '../utils/storage';
import { getLeaderboardRuns, LeaderboardEntry } from '../utils/blueprintShare';
import { soundEngine } from '../utils/audio';
import { seedAllVerificationTestSaves } from '../utils/checkpointTestSaves';
import { PWAInstallButton } from './PWAInstallButton';
import { MoreLikeThisSection } from './MoreLikeThisSection';
import { LandingShowcaseSections } from './LandingShowcaseSections';
import { OwnerVaultModal } from './OwnerVaultModal';
import heroSanctuaryBackdrop from '../assets/images/hero_sanctuary_backdrop_1796663178830.jpg';
import emblemSanctuaryCrest from '../assets/images/emblem_sanctuary_crest_1796663180269.jpg';
import bannerCommandVista from '../assets/images/banner_command_vista_1796663178713.jpg';

interface MainMenuProps {
  onStartNewGame: (config: {
    characterName: string;
    difficulty: Difficulty;
    gameMode: GameMode;
    seed: number;
    sandboxSettings: SandboxSettings;
    earthOrigin?: EarthOriginConfig;
  }) => void;
  onContinueGame: () => void;
  onLoadSaveSlot: (slotId: string) => void;
  onOpenAchievements?: () => void;
  onOpenCompendium?: () => void;
  onOpenProfile?: (tab?: ProfileTabId) => void;
  onSaveSlotsChanged?: (hasSaves: boolean) => void;
  currentUser?: AuthUser | null;
  survivorProfile?: SurvivorProfileData | null;
  hasContinue: boolean;
  isLaunching?: boolean;
  launchError?: string | null;
  onDismissError?: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  onStartNewGame,
  onContinueGame,
  onLoadSaveSlot,
  onOpenAchievements,
  onOpenCompendium,
  onOpenProfile,
  onSaveSlotsChanged,
  currentUser = null,
  survivorProfile = null,
  hasContinue,
  isLaunching = false,
  launchError = null,
  onDismissError,
}) => {
  const [showNewGameModal, setShowNewGameModal] = useState(false);
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [showControlsModal, setShowControlsModal] = useState(false);
  const [showHallOfFame, setShowHallOfFame] = useState(false);
  const [showSandboxDrawer, setShowSandboxDrawer] = useState(false);
  const [showOwnerVault, setShowOwnerVault] = useState(false);
  const [leaderboardRuns, setLeaderboardRuns] = useState<LeaderboardEntry[]>([]);
  const [saveSlots, setSaveSlots] = useState<SaveSlotMetadata[]>([]);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotMetadata | null>(null);
  const [renamingSlotId, setRenamingSlotId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isSeedingTestSaves, setIsSeedingTestSaves] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [crestImgFailed, setCrestImgFailed] = useState(false);
  const [vistaImgFailed, setVistaImgFailed] = useState(false);

  // New Game Form
  const [characterName, setCharacterName] = useState(
    survivorProfile?.designation || currentUser?.username || 'Survivor'
  );
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [gameMode, setGameMode] = useState<GameMode>('survival');
  const [seed, setSeed] = useState(42);
  const [selectedOrigin, setSelectedOrigin] = useState<EarthOriginConfig>(REAL_WORLD_START_REGIONS[0]);
  const [sandboxSettings, setSandboxSettings] = useState<SandboxSettings>({
    lootMultiplier: 1.0,
    zombieDensity: 1.0,
    dayLengthMultiplier: 1.0,
    weatherIntensity: 1.0,
    friendlyFire: false,
    permadeath: false,
    infinitePower: false,
  });

  useEffect(() => {
    loadSlots();
    setLeaderboardRuns(getLeaderboardRuns());
  }, [currentUser?.userId]);

  useEffect(() => {
    if (survivorProfile?.designation) {
      setCharacterName(survivorProfile.designation);
    } else if (currentUser?.username) {
      setCharacterName(currentUser.username);
    }
  }, [survivorProfile?.designation, currentUser?.username]);

  const loadSlots = async () => {
    const slots = await getAllSaveSlots();
    setSaveSlots(slots);
    onSaveSlotsChanged?.(slots.length > 0);
  };

  const handleLaunchNew = () => {
    if (isLaunching) return;
    soundEngine.playBuildSnap();
    setShowNewGameModal(false);
    onStartNewGame({
      characterName,
      difficulty,
      gameMode,
      seed,
      sandboxSettings,
      earthOrigin: selectedOrigin,
    });
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto overflow-x-hidden bg-[#04060a] font-sans text-slate-100 select-none">
      {/* Full-Bleed Architectural Sanctuary Backdrop & Scrims */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {!heroImgFailed ? (
          <img
            src={heroSanctuaryBackdrop}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="h-full w-full object-cover opacity-55 animate-lsr-hero-drift"
          />
        ) : (
          <div className="h-full w-full bg-[radial-gradient(ellipse_at_top_right,rgba(229,185,99,0.16),rgba(8,12,20,0.95)_55%,#04060a_100%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#04060a]/96 via-[#05080f]/82 to-[#04060a]/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#04060a] via-transparent to-[#04060a]/75" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_30%,rgba(229,185,99,0.09),transparent_52%)]" />
      </div>

      {/* Top Architectural Navigation Bar (Strict 3-Zone Contract) */}
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-8 pt-[max(1rem,var(--sat))] pb-4 border-b border-white/10">
        {/* Zone 1: Single-Element Brand Wordmark + Crest */}
        <a
          href="/"
          className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none"
        >
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-[#e5b963]/40 bg-[#080c14] shrink-0">
            {!crestImgFailed ? (
              <img
                src={emblemSanctuaryCrest}
                alt="Last Sanctuary Crest"
                referrerPolicy="no-referrer"
                onError={() => setCrestImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Shield className="h-4 w-4 text-[#e5b963]" />
            )}
          </span>
          <span className="font-display text-sm sm:text-base font-bold tracking-[0.14em] text-white">
            LAST SANCTUARY: REBIRTH
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300"
        >
          <a
            href="/about.html"
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#f4d58d] transition-colors"
          >
            About
          </a>
          <a
            href="/guide.html"
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#f4d58d] transition-colors"
          >
            Survival Guide
          </a>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              setLeaderboardRuns(getLeaderboardRuns());
              setShowHallOfFame(true);
            }}
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#f4d58d] transition-colors cursor-pointer"
          >
            Hall of Fame
          </button>
          <a
            href="/sitemap.html"
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#f4d58d] transition-colors"
          >
            Site Map
          </a>
        </nav>

        {/* Zone 3: Active Survivor Profile & Security Portal */}
        <div className="flex items-center shrink-0">
          {currentUser && onOpenProfile ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onOpenProfile('overview');
              }}
              aria-label="Open Survivor Profile and Account Security"
              title={`${currentUser.username} (${currentUser.userId})`}
              className="lsr-btn-obsidian inline-flex items-center gap-2 rounded-lg px-3 sm:px-3.5 py-2 text-[10px] sm:text-xs font-mono font-semibold tracking-[0.06em] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#e5b963] shrink-0" />
              <span className="text-white truncate max-w-[120px] sm:max-w-[160px]">
                {survivorProfile?.designation || currentUser.username}
              </span>
              <span className="hidden md:inline text-[#f4d58d]">· {currentUser.userId}</span>
              {currentUser.isGuest && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-300">
                  GUEST
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                setShowOwnerVault(true);
              }}
              aria-label="Open Owner Aditya Encrypted Vault"
              title="Open Owner Vault (Password Protected)"
              className="lsr-btn-obsidian inline-flex items-center gap-2 rounded-lg px-3 sm:px-3.5 py-2 text-[10px] sm:text-xs font-mono font-semibold tracking-[0.12em] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="inline-flex h-2.5 w-3.5 overflow-hidden rounded-[2px] border border-white/25 shrink-0 flex-col">
                <span className="h-1/3 w-full bg-[#FF9933]" />
                <span className="h-1/3 w-full bg-white" />
                <span className="h-1/3 w-full bg-[#138808]" />
              </span>
              <span className="text-[#f4d58d] hidden sm:inline">OWNER-ADITYA · MADE IN INDIA</span>
              <span className="text-[#f4d58d] sm:hidden">OWNER VAULT</span>
              <Lock className="h-3 w-3 text-[#e5b963]/80 shrink-0" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-8 pt-6 sm:pt-10 pb-10 [@media(max-height:540px)]:pt-3">
        <section aria-label="Sanctuary Hero" className="min-h-[calc(100dvh-140px)] flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-8 lg:gap-10">
          {/* Left Focal Hero Column */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            {/* Unboxed Metadata Kicker (Zero-Pill Discipline) */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tracking-wide text-[#e5b963]">
              <span>Open-World Survival RPG</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>37 Earth Biomes</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>WGS-84 Telemetry</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  setShowOwnerVault(true);
                }}
                aria-label="Open Owner Aditya Encrypted Vault"
                title="Open Owner Vault (Password Protected)"
                className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold tracking-[0.08em] text-[#f4d58d] hover:text-white transition-colors cursor-pointer"
              >
                <span className="inline-flex h-2.5 w-3.5 overflow-hidden rounded-[2px] border border-white/25 shrink-0 flex-col">
                  <span className="h-1/3 w-full bg-[#FF9933]" />
                  <span className="h-1/3 w-full bg-white" />
                  <span className="h-1/3 w-full bg-[#138808]" />
                </span>
                <span>OWNER-ADITYA, MADE IN INDIA</span>
                <Lock className="h-3 w-3 text-[#e5b963]/80" />
              </button>
            </div>

            <h1
              className="mt-3 font-display text-4xl sm:text-6xl xl:text-[4.25rem] [@media(max-height:500px)]:text-3xl font-extrabold tracking-tight text-white leading-[1.02]"
              style={{ textWrap: 'balance' }}
            >
              LAST SANCTUARY
            </h1>
            <h2 className="mt-1.5 font-display text-xl sm:text-3xl [@media(max-height:500px)]:text-lg font-bold tracking-[0.28em] text-[#f4d58d]">
              REBIRTH
            </h2>

            <p className="mt-4 max-w-xl text-sm sm:text-[15px] text-slate-300 leading-relaxed [@media(max-height:460px)]:hidden">
              Command humanity’s final architectural citadel. Gather wild resources across real-world geography, fortify The Aurelion &amp; The Nexus, ride AI-operated rail networks, and endure the 20-day outbreak.
            </p>

            {/* Launch Error Banner */}
            {launchError && (
              <div className="mt-4 flex w-full max-w-lg items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-950/90 px-4 py-3 text-xs text-rose-100 shadow-lg">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <div className="flex-1">
                  <div className="font-bold text-rose-300">Unable to Start 3D World</div>
                  <p className="mt-0.5 text-rose-200/90 leading-relaxed">{launchError}</p>
                  {/webgl|context/i.test(launchError) && (
                    <button
                      onClick={() => window.location.reload()}
                      className="mt-2 inline-flex items-center rounded-lg border border-rose-400/50 bg-rose-900/70 px-2.5 py-1 text-[11px] font-bold text-rose-100 hover:bg-rose-800 cursor-pointer"
                    >
                      Reload Tab
                    </button>
                  )}
                </div>
                {onDismissError && (
                  <button
                    onClick={onDismissError}
                    className="rounded p-1 text-rose-300 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {/* Primary Action Cluster */}
            <div className="mt-6 flex flex-col gap-3 max-w-xl">
              <div className={`grid gap-3 ${hasContinue ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                <button
                  onClick={() => {
                    soundEngine.playUIClick();
                    setGameMode('story');
                    setShowNewGameModal(true);
                  }}
                  className="lsr-cta-gold flex items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-xs sm:text-sm font-display font-bold tracking-[0.06em] cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4 text-[#090b10] shrink-0" />
                  <span>Story: Beginning of the End</span>
                </button>

                {hasContinue && (
                  <button
                    onClick={() => {
                      soundEngine.playUIClick();
                      onContinueGame();
                    }}
                    className="lsr-btn-obsidian flex items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-xs sm:text-sm font-display font-bold tracking-[0.06em] text-white cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-[#e5b963] text-[#e5b963] shrink-0" />
                    <span>Continue Saved World</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  onClick={() => {
                    soundEngine.playUIClick();
                    setGameMode('survival');
                    setShowNewGameModal(true);
                  }}
                  className="lsr-btn-obsidian flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Shield className="h-4 w-4 text-[#e5b963] shrink-0" />
                  <span>Survival Sandbox</span>
                </button>

                <button
                  onClick={() => {
                    soundEngine.playUIClick();
                    loadSlots();
                    setShowLoadModal(true);
                  }}
                  className="lsr-btn-obsidian flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>Load Save Slot</span>
                </button>

                <button
                  onClick={() => {
                    soundEngine.playUIClick();
                    setShowControlsModal(true);
                  }}
                  className="lsr-btn-obsidian flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Controls &amp; Guide</span>
                </button>
              </div>

              <PWAInstallButton />
            </div>
          </div>

          {/* Right Architectural Showcase & Archive Panel */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="lsr-obsidian-glass lsr-corner-accent flex h-full flex-col overflow-hidden rounded-2xl">
              {/* Showcase Visual */}
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#06090f]">
                {!vistaImgFailed ? (
                  <img
                    src={bannerCommandVista}
                    alt="The Aurelion Sanctuary command overlook"
                    referrerPolicy="no-referrer"
                    onError={() => setVistaImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0c1320] to-[#05070c]">
                    <Compass className="h-10 w-10 text-[#e5b963]/70" />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080c14] via-[#080c14]/35 to-transparent"
                />
                <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-[#f4d58d]">Sanctuary Command</div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white">
                      The Aurelion &amp; Nexus
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-300 tabular-nums whitespace-nowrap">
                    20 Days · 200 Missions
                  </span>
                </div>
              </div>

              {/* Clean Metrics & Archive Access */}
              <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                {currentUser && onOpenProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      onOpenProfile('overview');
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#e5b963]/30 bg-[#e5b963]/8 px-3.5 py-2.5 text-left hover:border-[#e5b963]/60 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[#e5b963]">
                        {currentUser.isGuest ? 'Temporary Guest Identity' : 'Active Survivor Dossier'}
                      </div>
                      <div className="text-xs font-bold text-white truncate mt-0.5">
                        {survivorProfile?.designation || currentUser.username}{' '}
                        <span className="font-mono font-normal text-slate-400">
                          · {currentUser.userId}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-[#f4d58d] shrink-0">
                      Profile →
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
                  <div className="py-1">
                    <div className="font-display text-lg font-bold text-white">37</div>
                    <div className="text-[11px] text-slate-400">Earth Biomes</div>
                  </div>
                  <div className="border-x border-white/10 py-1">
                    <div className="font-display text-lg font-bold text-[#f4d58d]">38</div>
                    <div className="text-[11px] text-slate-400">Landmarks</div>
                  </div>
                  <div className="py-1">
                    <div className="font-display text-lg font-bold text-emerald-400">35</div>
                    <div className="text-[11px] text-slate-400">Fauna Species</div>
                  </div>
                </div>

                <div className="lsr-gold-rule" />

                <div className="flex flex-col gap-2">
                  {onOpenCompendium && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUIClick();
                        onOpenCompendium();
                      }}
                      className="lsr-btn-obsidian flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <BookMarked className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span className="truncate">37 Biomes &amp; Wildlife Codex</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </button>
                  )}

                  {onOpenAchievements && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUIClick();
                        onOpenAchievements();
                      }}
                      className="lsr-btn-obsidian flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Award className="h-4 w-4 text-[#e5b963] shrink-0" />
                        <span className="truncate">Achievements &amp; Career</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      setLeaderboardRuns(getLeaderboardRuns());
                      setShowHallOfFame(true);
                    }}
                    className="lsr-btn-obsidian flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Trophy className="h-4 w-4 text-[#f4d58d] shrink-0" />
                      <span className="truncate">Survival Hall of Fame</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {leaderboardRuns.length} Runs
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quiet World Dossier Scroll Anchor */}
        <div className="mt-8 flex items-center justify-center sm:justify-start">
          <a
            href="#world-dossier"
            onClick={(e) => {
              e.preventDefault();
              soundEngine.playUIClick();
              document.getElementById('world-dossier')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 text-xs font-mono text-slate-400 hover:text-[#f4d58d] transition-colors"
          >
            <span>Explore World Dossier &amp; Graphics Architecture</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#e5b963]" />
          </a>
        </div>
        </section>

        {/* Interactive World Dossier & Hardware Graphics Showcase */}
        <LandingShowcaseSections
          onStartStory={() => {
            setGameMode('story');
            setShowNewGameModal(true);
          }}
          onStartSandbox={() => {
            setGameMode('survival');
            setShowNewGameModal(true);
          }}
          onOpenCompendium={onOpenCompendium}
          onOpenControls={() => setShowControlsModal(true)}
        />

        {/* More Like This Showcase */}
        <MoreLikeThisSection />

        {/* Quiet Editorial Footer */}
        <footer className="mt-14 border-t border-white/10 pt-6 pb-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                setShowOwnerVault(true);
              }}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-widest text-[#e5b963] hover:text-[#f4d58d] transition-colors cursor-pointer"
              title="Open Owner Vault (Password Protected)"
            >
              <Lock className="h-3 w-3" />
              <span>OWNER-ADITYA, MADE IN INDIA</span>
            </button>
            <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
            <span className="text-[11px] text-slate-500">Three.js WebGL Survival Engine</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]">
            <a href="/about.html" className="hover:text-[#f4d58d] transition-colors">
              About the Game
            </a>
            <span aria-hidden="true">·</span>
            <a href="/guide.html" className="hover:text-[#f4d58d] transition-colors">
              Survival Guide &amp; FAQ
            </a>
            <span aria-hidden="true">·</span>
            <a href="/sitemap.html" className="hover:text-[#f4d58d] transition-colors">
              HTML Sitemap
            </a>
            <span aria-hidden="true">·</span>
            <a href="/sitemap.xml" className="hover:text-[#f4d58d] transition-colors">
              XML Sitemap
            </a>
          </div>
        </footer>
      </main>

      {/* --- New Game Configuration Modal --- */}
      {showNewGameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
          <div className="lsr-obsidian-glass flex w-full max-w-lg max-h-[90dvh] overflow-y-auto flex-col rounded-2xl p-4 sm:p-6 text-slate-100">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Initialize New Sanctuary</h3>
              <button
                onClick={() => setShowNewGameModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Survivor Designation
                </label>
                <input
                  type="text"
                  value={characterName}
                  onChange={(e) => setCharacterName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#06090f]/90 px-3.5 py-2.5 text-sm text-white focus:border-[#e5b963] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Simulation Mode
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {[
                    { id: 'story', title: 'Story Campaign', desc: '20-day chronicle & origin storyline' },
                    { id: 'survival', title: 'Survival RPG', desc: 'Gathering, hunger, night hordes' },
                    { id: 'creative', title: 'Creative Builder', desc: 'Infinite health & free building' },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      onClick={() => setGameMode(mode.id as GameMode)}
                      className={`flex flex-col rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        gameMode === mode.id
                          ? 'border-[#e5b963] bg-[#e5b963]/15'
                          : 'border-white/10 bg-[#080d16]/70 hover:border-white/25'
                      }`}
                    >
                      <span className="text-xs font-bold text-white">{mode.title}</span>
                      <span className="text-[11px] text-slate-400 mt-0.5 leading-snug">{mode.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  World Hostility Difficulty
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'explorer', label: 'Explorer' },
                    { id: 'standard', label: 'Standard' },
                    { id: 'survivor', label: 'Survivor' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setDifficulty(d.id as Difficulty)}
                      className={`rounded-xl border py-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        difficulty === d.id
                          ? 'lsr-cta-gold font-bold'
                          : 'border-white/10 bg-[#080d16]/80 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Procedural World Seed
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(parseInt(e.target.value) || 42)}
                    className="flex-1 rounded-xl border border-white/15 bg-[#06090f]/90 px-3.5 py-2 text-sm font-mono tabular-nums text-white focus:border-[#e5b963] focus:outline-none"
                  />
                  <button
                    onClick={() => setSeed(Math.floor(Math.random() * 90000) + 1000)}
                    className="lsr-btn-obsidian rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Randomize
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-1.5">
                  <Globe className="h-3.5 w-3.5 text-sky-400" />
                  <span>Real Earth Deployment Region (WGS-84)</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {REAL_WORLD_START_REGIONS.map((region) => {
                    const active = selectedOrigin.id === region.id;
                    return (
                      <button
                        key={region.id}
                        type="button"
                        onClick={() => setSelectedOrigin(region)}
                        className={`flex flex-col rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-sky-400/75 bg-sky-500/15 text-white'
                            : 'border-white/10 bg-[#080d16]/70 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span className="text-[11px] font-bold truncate">{region.name}</span>
                        <span className="text-[10px] font-mono text-slate-400 truncate tabular-nums">
                          {region.country} · {EarthProjection.formatLatLon(region.lat, region.lon)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sandbox Customizer Drawer */}
              <div className="rounded-xl border border-white/10 bg-[#06090f]/70">
                <button
                  type="button"
                  onClick={() => setShowSandboxDrawer((v) => !v)}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Sliders className="h-3.5 w-3.5 text-[#e5b963]" />
                    <span>Sandbox Rules Customizer</span>
                  </span>
                  <span className="text-[11px] font-mono text-[#f4d58d]">
                    {showSandboxDrawer ? 'Hide' : 'Configure'}
                  </span>
                </button>
                {showSandboxDrawer && (
                  <div className="border-t border-white/10 p-3.5 flex flex-col gap-3 text-xs font-mono tabular-nums">
                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Loot Yield Multiplier</span>
                        <span>{sandboxSettings.lootMultiplier.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="3.0"
                        step="0.25"
                        value={sandboxSettings.lootMultiplier}
                        onChange={(e) =>
                          setSandboxSettings((s) => ({ ...s, lootMultiplier: parseFloat(e.target.value) }))
                        }
                        className="w-full cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Zombie Horde Density</span>
                        <span>{sandboxSettings.zombieDensity.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2.5"
                        step="0.25"
                        value={sandboxSettings.zombieDensity}
                        onChange={(e) =>
                          setSandboxSettings((s) => ({ ...s, zombieDensity: parseFloat(e.target.value) }))
                        }
                        className="w-full cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Daylight Cycle Duration</span>
                        <span>{sandboxSettings.dayLengthMultiplier.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2.0"
                        step="0.25"
                        value={sandboxSettings.dayLengthMultiplier}
                        onChange={(e) =>
                          setSandboxSettings((s) => ({ ...s, dayLengthMultiplier: parseFloat(e.target.value) }))
                        }
                        className="w-full cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Weather Storm Intensity</span>
                        <span>{sandboxSettings.weatherIntensity.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="2.0"
                        step="0.25"
                        value={sandboxSettings.weatherIntensity}
                        onChange={(e) =>
                          setSandboxSettings((s) => ({ ...s, weatherIntensity: parseFloat(e.target.value) }))
                        }
                        className="w-full cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-wrap gap-4 pt-1 font-sans">
                      <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sandboxSettings.permadeath}
                          onChange={(e) => setSandboxSettings((s) => ({ ...s, permadeath: e.target.checked }))}
                          className="accent-rose-500"
                        />
                        <span>Permadeath</span>
                      </label>
                      <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sandboxSettings.infinitePower}
                          onChange={(e) => setSandboxSettings((s) => ({ ...s, infinitePower: e.target.checked }))}
                        />
                        <span>Infinite Base Power</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={handleLaunchNew}
                className="lsr-cta-gold mt-2 w-full rounded-xl py-3.5 text-sm font-display font-bold tracking-[0.08em] cursor-pointer"
              >
                Start Simulation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- Survival Hall of Fame --- */}
      {showHallOfFame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
          <div className="lsr-obsidian-glass flex w-full max-w-lg max-h-[86dvh] flex-col rounded-2xl p-5 text-slate-100">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <Trophy className="h-5 w-5 text-[#e5b963]" />
                <h3 className="font-display text-lg font-bold text-white">Survival Hall of Fame</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHallOfFame(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex-1 overflow-y-auto flex flex-col gap-2">
              {leaderboardRuns.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No completed or fallen runs recorded on this device yet. Survive, extract, or fall in battle to log your career score.
                </div>
              ) : (
                leaderboardRuns.map((run, idx) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080d16]/80 px-4 py-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">
                        #{idx + 1} · {run.survivorName} {run.extracted ? '(Extracted)' : '(Fallen)'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                        Day {run.daysSurvived} · {run.kills} Kills · {run.bosses} Bosses · NG+ {run.rebirths}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] capitalize text-[#f4d58d]">{run.difficulty}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- Load Game Modal --- */}
      {showLoadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
          <div className="lsr-obsidian-glass flex max-h-[88dvh] w-full max-w-xl flex-col rounded-2xl p-4 sm:p-6 text-slate-100">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Saved Sanctuary Worlds</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Storyline checkpoints, objectives, inventory, and world restoration
                </p>
              </div>
              <button
                onClick={() => {
                  setShowLoadModal(false);
                  setConfirmDeleteSlot(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5b963]/25 bg-[#e5b963]/8 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#e5b963] shrink-0" />
                <span className="text-xs text-[#f4d58d]">
                  Checkpoints &amp; JSON Backup Restore
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const raw = await file.text();
                      const imported = await validateAndImportSaveJson(raw);
                      await loadSlots();
                      soundEngine.playBuildSnap();
                      setSaveStatus({
                        type: 'success',
                        text: `Imported "${imported.name}" successfully.`,
                      });
                    } catch (err: any) {
                      setSaveStatus({
                        type: 'error',
                        text: err?.message || 'Failed to import save file.',
                      });
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="lsr-btn-obsidian flex items-center gap-1.5 rounded-lg text-[11px] font-semibold px-2.5 py-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-[#e5b963]" />
                  <span>Import JSON</span>
                </button>
                <button
                  onClick={async () => {
                    setIsSeedingTestSaves(true);
                    await seedAllVerificationTestSaves();
                    await loadSlots();
                    setIsSeedingTestSaves(false);
                    soundEngine.playBuildSnap();
                    setSaveStatus({ type: 'success', text: 'Verification checkpoint saves seeded.' });
                  }}
                  disabled={isSeedingTestSaves}
                  className="lsr-cta-gold rounded-lg text-[11px] font-bold px-3 py-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSeedingTestSaves ? 'Seeding...' : 'Seed Test Saves'}
                </button>
              </div>
            </div>

            {saveStatus && (
              <div
                className={`mt-2.5 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                  saveStatus.type === 'success'
                    ? 'border-emerald-800/70 bg-emerald-950/60 text-emerald-300'
                    : 'border-rose-800/70 bg-rose-950/60 text-rose-300'
                }`}
              >
                {saveStatus.text}
              </div>
            )}

            <div className="flex-1 overflow-y-auto py-3 flex flex-col gap-2.5">
              {saveSlots.length > 0 ? (
                saveSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080d16]/80 p-3.5 hover:border-[#e5b963]/35 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {renamingSlotId === slot.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              maxLength={64}
                              className="rounded-lg border border-[#e5b963]/50 bg-[#04060a] px-2.5 py-1 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const trimmed = renameDraft.trim();
                                if (!trimmed) return;
                                await renameSaveSlot(slot.id, trimmed);
                                setRenamingSlotId(null);
                                await loadSlots();
                                setSaveStatus({ type: 'success', text: `Renamed save to "${trimmed}".` });
                              }}
                              className="rounded-lg bg-[#e5b963] px-2.5 py-1 text-[11px] font-bold text-[#090b10] cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingSlotId(null)}
                              className="rounded-lg bg-white/10 px-2 py-1 text-[11px] text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="font-bold text-sm text-white">{slot.name}</span>
                        )}
                        {slot.isFreeExploration ? (
                          <span className="text-[11px] font-mono text-sky-300">
                            · Free Exploration
                          </span>
                        ) : slot.missionNumber ? (
                          <span className="text-[11px] font-mono text-[#f4d58d] tabular-nums">
                            · Day {slot.campaignDay || slot.dayCount} · M{slot.missionNumber.toString().padStart(2, '0')}
                          </span>
                        ) : null}
                      </div>

                      {slot.missionTitle && (
                        <div className="text-xs font-semibold text-slate-200 mt-1">
                          {slot.missionTitle}
                          {slot.progressPercent !== undefined && (
                            <span className="text-slate-400 font-normal ml-1.5 tabular-nums">
                              ({slot.progressPercent}% complete)
                            </span>
                          )}
                        </div>
                      )}

                      {slot.checkpointId && (
                        <div className="text-[11px] text-[#e5b963]/85 font-mono mt-0.5">
                          Checkpoint: {slot.checkpointId}
                        </div>
                      )}

                      <div className="text-[11px] text-slate-400 font-mono mt-1 tabular-nums">
                        {slot.difficulty} · {slot.timeString} · {new Date(slot.timestamp).toLocaleDateString()}{' '}
                        {new Date(slot.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          soundEngine.playUIClick();
                          setShowLoadModal(false);
                          onLoadSaveSlot(slot.id);
                        }}
                        className="lsr-cta-gold rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSlotId(slot.id);
                          setRenameDraft(slot.name);
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:text-[#f4d58d] hover:bg-white/10 cursor-pointer transition-colors"
                        title="Rename Save Slot"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await downloadSaveSlotJson(slot.id);
                          setSaveStatus(
                            ok
                              ? { type: 'success', text: `Exported "${slot.name}" as JSON backup.` }
                              : { type: 'error', text: 'Could not read save slot for export.' }
                          );
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:text-[#f4d58d] hover:bg-white/10 cursor-pointer transition-colors"
                        title="Export Save JSON"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          soundEngine.playUIClick();
                          setConfirmDeleteSlot(slot);
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:text-rose-400 hover:bg-white/10 cursor-pointer transition-colors"
                        title="Delete Save"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400 py-12">
                  <p>No saved sanctuary worlds detected.</p>
                  <p className="mt-1 text-slate-500">Import a JSON backup or click &ldquo;Seed Test Saves&rdquo; above.</p>
                </div>
              )}
            </div>

            {confirmDeleteSlot && (
              <div className="rounded-xl border border-rose-900/80 bg-rose-950/60 p-4 flex flex-col gap-2 mt-2">
                <div className="flex items-center gap-2 text-rose-300 text-xs font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>Delete Save Slot: {confirmDeleteSlot.name}?</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Are you sure you want to delete this save slot? This action is permanent and cannot be undone.
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    onClick={async () => {
                      await deleteSaveSlot(confirmDeleteSlot.id);
                      setConfirmDeleteSlot(null);
                      await loadSlots();
                    }}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs px-3.5 py-1.5 cursor-pointer shadow"
                  >
                    Confirm Delete
                  </button>
                  <button
                    onClick={() => setConfirmDeleteSlot(null)}
                    className="rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-semibold text-xs px-3.5 py-1.5 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* --- Controls Modal --- */}
      {showControlsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
          <div className="lsr-obsidian-glass flex w-full max-w-lg max-h-[90dvh] overflow-y-auto flex-col rounded-2xl p-4 sm:p-6 text-slate-100">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Survivor Controls &amp; Keybindings</h3>
              <button
                onClick={() => setShowControlsModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2 text-xs">
              {[
                { key: 'W / A / S / D', action: 'Move Survivor / Drive Vehicle or Boat' },
                { key: 'L-Ctrl', action: 'Crouch Stealth / Swim Dive' },
                { key: 'Tab', action: 'Quick-Swap Melee / Ranged Hotbar Slot' },
                { key: 'G / U', action: 'Throw Molotov or Flare / Cast Fishing Rod' },
                { key: '[', action: 'Toggle Emergency Ham Radio & Bounties' },
                { key: 'Left Click', action: 'Attack / Headshot / Harvest / Place Structure' },
                { key: 'Space / Shift', action: 'Jump or Surface / Sprint' },
                { key: 'E', action: 'Interact (Gates, Stashes, Salvage Bench, Beacon, Vehicles)' },
                { key: 'H / L', action: 'Vehicle or Train Horn / Headlights' },
                { key: 'B / I / C / K', action: 'Build / Backpack / Stats & Perks / Craft' },
                { key: 'M / N / V / P', action: 'Map / Minimap / Camera Perspective / Photo Mode' },
                { key: 'Q / F / Z', action: 'Quick-Heal / Flashlight / Bio-Scanner' },
                { key: 'R / 1-8', action: 'Rotate Blueprint / Equip Hotbar Slot' },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#080d16]/75 px-3 py-2 border border-white/10"
                >
                  <span className="font-mono font-bold text-[#f4d58d] bg-white/8 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
                    {item.key}
                  </span>
                  <span className="text-slate-300 font-medium text-right">{item.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* --- Owner Encrypted Vault Modal --- */}
      <OwnerVaultModal isOpen={showOwnerVault} onClose={() => setShowOwnerVault(false)} />
    </div>
  );
};
