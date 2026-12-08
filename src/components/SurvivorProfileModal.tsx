import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Backpack,
  BookOpen,
  Camera,
  Car,
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FolderOpen,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Swords,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../data/achievements';
import type {
  ActiveSessionInfo,
  AuthUser,
  CredentialHistoryItem,
  DbAchievementItem,
  PolicyStatus,
  SurvivorProfileData,
} from '../types/auth';
import type { SaveSlotMetadata } from '../types/game';
import {
  changePasswordWithReauth,
  confirmCredentialBackup,
  deleteAccountWithReauth,
  downloadCredentialBackupFile,
  fetchSurvivorProfile,
  logoutAllDevices,
  logoutCurrentSession,
  revokeSessionById,
  rotateAccountKeyWithReauth,
  rotateActiveSession,
  rotateGuestSession,
  safeCopyText,
  updateSurvivorProfile,
  upgradeGuestToRegistered,
} from '../utils/authClient';
import {
  deleteSaveSlot,
  downloadSaveSlotJson,
  getAllSaveSlots,
  renameSaveSlot,
} from '../utils/storage';
import { soundEngine } from '../utils/audio';
import survivorAvatarVanguard from '../assets/images/survivor_avatar_vanguard_1796738661433.jpg';
import bannerCommandVista from '../assets/images/banner_command_vista_1796663178713.jpg';
import emblemSanctuaryCrest from '../assets/images/emblem_sanctuary_crest_1796663180269.jpg';

export type ProfileTabId =
  | 'overview'
  | 'statistics'
  | 'progression'
  | 'story'
  | 'inventory'
  | 'vehicles'
  | 'achievements'
  | 'saves'
  | 'friends'
  | 'security'
  | 'settings';

interface SurvivorProfileModalProps {
  isOpen: boolean;
  isOnboardingGate?: boolean;
  initialTab?: ProfileTabId;
  user: AuthUser;
  profile: SurvivorProfileData;
  activeSessions: ActiveSessionInfo[];
  credentialHistory?: CredentialHistoryItem[];
  achievements?: DbAchievementItem[];
  policyStatus: PolicyStatus;
  onProfileUpdated: (nextProfile: SurvivorProfileData, nextSessions?: ActiveSessionInfo[]) => void;
  onUserUpgraded: (nextUser: AuthUser, nextProfile: SurvivorProfileData) => void;
  onLoggedOut: () => void;
  onProceedToMenu: () => void;
  onLoadSaveSlot: (slotId: string) => void;
  onStartNewGame: () => void;
  onOpenPrivacyPolicy: () => void;
  onOpenAccountPortal?: () => void;
  onClose?: () => void;
}

const AVATAR_OPTIONS = [
  { id: 'vanguard_wolf', label: 'Vanguard Recon', title: 'Field Recon Specialist' },
  { id: 'aurelion_crest', label: 'Aurelion Crest', title: 'Sanctuary Citadel Officer' },
  { id: 'orion_specialist', label: 'ORION Specialist', title: 'Orbital Telemetry Operative' },
  { id: 'rail_engineer', label: 'Rail Engineer', title: 'AI Railway Chief' },
];

const SIDEBAR_TABS: Array<{ id: ProfileTabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <UserCheck className="h-4 w-4" /> },
  { id: 'statistics', label: 'Statistics', icon: <Activity className="h-4 w-4" /> },
  { id: 'progression', label: 'Mission Progress', icon: <TrendingUp className="h-4 w-4" /> },
  { id: 'inventory', label: 'Inventory', icon: <Backpack className="h-4 w-4" /> },
  { id: 'vehicles', label: 'Vehicles', icon: <Car className="h-4 w-4" /> },
  { id: 'friends', label: 'Companions', icon: <Users className="h-4 w-4" /> },
  { id: 'achievements', label: 'Achievements', icon: <Award className="h-4 w-4" /> },
  { id: 'saves', label: 'Save Slots', icon: <FolderOpen className="h-4 w-4" /> },
  { id: 'security', label: 'Account Security', icon: <Shield className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <Sliders className="h-4 w-4" /> },
];

function formatPlaytime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${Math.floor(seconds % 60)}s`;
}

export const SurvivorProfileModal: React.FC<SurvivorProfileModalProps> = ({
  isOpen,
  isOnboardingGate = false,
  initialTab = 'overview',
  user,
  profile,
  activeSessions,
  credentialHistory: initialHistory = [],
  achievements: dbAchievements = [],
  policyStatus,
  onProfileUpdated,
  onUserUpgraded,
  onLoggedOut,
  onProceedToMenu,
  onLoadSaveSlot,
  onStartNewGame,
  onOpenPrivacyPolicy,
  onOpenAccountPortal,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTabId>(initialTab);
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>(activeSessions);
  const [credHistory, setCredHistory] = useState<CredentialHistoryItem[]>(initialHistory);
  const [saveSlots, setSaveSlots] = useState<SaveSlotMetadata[]>([]);

  // Overview Editing & Avatar Selector
  const [isEditingIdentity, setIsEditingIdentity] = useState(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [bioDraft, setBioDraft] = useState(profile.bio);
  const [designationDraft, setDesignationDraft] = useState(profile.designation);
  const [avatarDraft, setAvatarDraft] = useState(profile.avatar);
  const [copiedUserId, setCopiedUserId] = useState(false);

  // Save Rename / Delete
  const [renamingSlotId, setRenamingSlotId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteSave, setConfirmDeleteSave] = useState<SaveSlotMetadata | null>(null);

  // Security Operations
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthKey, setReauthKey] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [rotatedKeyOnce, setRotatedKeyOnce] = useState<string | null>(null);
  const [copiedRotatedKey, setCopiedRotatedKey] = useState(false);
  const [backupConfirmedOnce, setBackupConfirmedOnce] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');

  // Guest Upgrade Form
  const [upgradeEmail, setUpgradeEmail] = useState('');
  const [upgradeUsername, setUpgradeUsername] = useState('');
  const [upgradePassword, setUpgradePassword] = useState('');
  const [showUpgradePass, setShowUpgradePass] = useState(false);
  const [upgradeConfirm, setUpgradeConfirm] = useState(false);
  const [upgradeTransferProgress, setUpgradeTransferProgress] = useState(true);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSessions(activeSessions);
  }, [activeSessions]);

  useEffect(() => {
    setCredHistory(initialHistory);
  }, [initialHistory]);

  useEffect(() => {
    setBioDraft(profile.bio);
    setDesignationDraft(profile.designation);
    setAvatarDraft(profile.avatar);
  }, [profile]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab === 'story' ? 'progression' : initialTab);
    setErrorMsg(null);
    setStatusMsg(null);
    getAllSaveSlots().then(setSaveSlots).catch(() => {});
    fetchSurvivorProfile()
      .then((res) => {
        onProfileUpdated(res.profile, res.activeSessions);
        setSessions(res.activeSessions);
        if (res.credentialHistory) {
          setCredHistory(res.credentialHistory);
        }
      })
      .catch(() => {});
  }, [isOpen, initialTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const earnedAchievementIds = useMemo(() => {
    const ids = new Set<string>();
    for (const a of profile.achievementsUnlocked) ids.add(a.id);
    for (const a of dbAchievements) ids.add(a.achievementId);
    return ids;
  }, [profile.achievementsUnlocked, dbAchievements]);

  const survivalRatePct = useMemo(() => {
    const health = profile.statistics.health;
    const vitalsAvg = Math.round((health + profile.statistics.hunger + profile.statistics.thirst) / 3);
    const infectionPenalty = Math.min(60, profile.statistics.infection);
    return Math.max(0, Math.min(100, Math.round(vitalsAvg - infectionPenalty * 0.5)));
  }, [profile.statistics]);

  const recentActivityItems = useMemo(() => {
    const items: Array<{ id: string; title: string; meta: string; tone: 'gold' | 'cyan' | 'emerald' }> = [];
    if (profile.storyProgress.missionTitle) {
      items.push({
        id: 'mission',
        title: `Active Mission: ${profile.storyProgress.missionTitle}`,
        meta: `Day ${profile.storyProgress.campaignDay} · ${profile.storyProgress.progressPercent}% Complete`,
        tone: 'gold',
      });
    }
    if (profile.achievementsUnlocked.length > 0) {
      const latestAch = profile.achievementsUnlocked[profile.achievementsUnlocked.length - 1];
      const def = ACHIEVEMENTS.find((a) => a.id === latestAch.id);
      items.push({
        id: 'ach',
        title: `Unlocked Achievement: ${def?.title || latestAch.id}`,
        meta: new Date(latestAch.unlockedAt).toLocaleDateString(),
        tone: 'emerald',
      });
    }
    if (saveSlots.length > 0) {
      const latestSave = saveSlots[0];
      items.push({
        id: 'save',
        title: `Checkpoint Recorded: ${latestSave.name}`,
        meta: `Day ${latestSave.dayCount} · ${new Date(latestSave.timestamp).toLocaleString()}`,
        tone: 'cyan',
      });
    } else {
      items.push({
        id: 'location',
        title: `Stationed at ${profile.statistics.currentLocation}`,
        meta: `${profile.survivalProgression.aurelionFloor} · ${profile.originRegion}`,
        tone: 'cyan',
      });
    }
    return items;
  }, [profile, saveSlots]);

  if (!isOpen) return null;

  const refreshSlots = async () => {
    const list = await getAllSaveSlots();
    setSaveSlots(list);
  };

  const handleCopyUserId = async () => {
    const ok = await safeCopyText(user.userId);
    if (ok) {
      setCopiedUserId(true);
      setTimeout(() => setCopiedUserId(false), 2000);
    }
  };

  const handleSaveOverview = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await updateSurvivorProfile({
        avatar: avatarDraft,
        designation: designationDraft,
        bio: bioDraft,
      });
      onProfileUpdated(res.profile, sessions);
      soundEngine.playBuildSnap();
      setIsEditingIdentity(false);
      setShowAvatarPicker(false);
      setStatusMsg('Survivor profile updated and saved.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateKey = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await rotateAccountKeyWithReauth({
        currentPassword: reauthPassword || undefined,
        currentAccountKey: reauthKey.replace(/\s+/g, '') || undefined,
      });
      setRotatedKeyOnce(res.accountKeyOnce);
      setBackupConfirmedOnce(false);
      if (res.credentialHistory) {
        setCredHistory(res.credentialHistory);
      }
      setReauthPassword('');
      setReauthKey('');
      soundEngine.playBuildSnap();
      setStatusMsg(
        `256-digit Account Credential rotated to v${res.credentialVersion}. Copy or download it now—it will not be shown again.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Credential rotation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRotatedBackup = async () => {
    setBusy(true);
    try {
      await confirmCredentialBackup();
      setBackupConfirmedOnce(true);
      setStatusMsg('Backup confirmation timestamp recorded on your account.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not confirm backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await changePasswordWithReauth({
        currentPassword: reauthPassword || undefined,
        currentAccountKey: reauthKey.replace(/\s+/g, '') || undefined,
        newPassword: newPasswordInput,
      });
      setReauthPassword('');
      setReauthKey('');
      setNewPasswordInput('');
      soundEngine.playBuildSnap();
      setStatusMsg('Password updated and all prior sessions revoked.');
      const prof = await fetchSurvivorProfile();
      setSessions(prof.activeSessions);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Password change failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteAccountWithReauth({
        currentPassword: reauthPassword || undefined,
        currentAccountKey: reauthKey.replace(/\s+/g, '') || undefined,
        confirmPhrase: deletePhrase.trim(),
      });
      onLoggedOut();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Account deletion failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await upgradeGuestToRegistered({
        email: upgradeEmail.trim(),
        username: upgradeUsername.trim(),
        password: upgradePassword,
        confirmGuestTransfer: upgradeConfirm,
        transferProgress: upgradeTransferProgress,
      });
      setRotatedKeyOnce(res.accountKeyOnce);
      setBackupConfirmedOnce(false);
      if (res.credentialHistory) {
        setCredHistory(res.credentialHistory);
      }
      if (res.user) {
        onUserUpgraded(res.user, res.profile);
      }
      soundEngine.playBuildSnap();
      setStatusMsg('Upgraded to permanent Survivor account! Save your 256-digit Account Credential below.');
      setUpgradePassword('');
      await refreshSlots();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Guest upgrade failed.');
    } finally {
      setBusy(false);
    }
  };

  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNextLevel)) * 100));
  const memberSinceLabel = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Today';

  const normalizedActiveTab = activeTab === 'story' ? 'progression' : activeTab;

  // SVG Donut Stroke Math
  const donutRadius = 40;
  const donutCirc = 2 * Math.PI * donutRadius;
  const donutDashOffset = donutCirc * (1 - survivalRatePct / 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060c]/95 p-2 sm:p-4 overflow-hidden">
      {/* Subtle tactical deep-blue Sanctuary ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(37,99,235,0.16),transparent_48%),radial-gradient(circle_at_80%_78%,rgba(229,185,99,0.09),transparent_52%)]"
      />

      <div className="relative z-10 flex w-full max-w-[1320px] h-[94dvh] flex-col rounded-2xl border border-[#38bdf8]/30 bg-[#060b16]/96 backdrop-blur-xl text-slate-100 shadow-[0_28px_90px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* TOP SANCTUARY HEADER BAR (Matches Survivor Profile UI Mockup) */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#38bdf8]/20 bg-[#070d1c]/95 px-3.5 sm:px-5 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={emblemSanctuaryCrest}
              alt="Last Sanctuary Emblem"
              className="h-9 w-9 rounded-lg border border-[#38bdf8]/40 object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-extrabold tracking-[0.12em] text-white truncate">
                LAST SANCTUARY
              </div>
              <div className="text-[10px] font-mono tracking-[0.16em] text-[#e5b963] truncate">
                ULTIMATE SURVIVAL WORLD · SURVIVOR PROFILE
              </div>
            </div>
          </div>

          {/* Center Quick Shortcuts (Desktop) */}
          <nav
            aria-label="Profile quick sections"
            className="hidden xl:flex items-center gap-1 rounded-xl border border-white/10 bg-[#040812] p-1 text-xs font-semibold"
          >
            {[
              { id: 'overview' as const, label: 'Profile', icon: <UserCheck className="h-3.5 w-3.5" /> },
              { id: 'progression' as const, label: 'Survivor Guide', icon: <BookOpen className="h-3.5 w-3.5" /> },
              { id: 'achievements' as const, label: 'Achievements', icon: <Award className="h-3.5 w-3.5" /> },
              { id: 'settings' as const, label: 'Settings', icon: <Sliders className="h-3.5 w-3.5" /> },
            ].map((item) => {
              const isCurrent = normalizedActiveTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    setActiveTab(item.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isCurrent
                      ? 'bg-[#1d4ed8]/35 text-sky-200 border border-sky-400/45 shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Resource Readout + Menu CTA */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-3 rounded-xl border border-white/10 bg-[#050a14] px-3 py-1.5 text-xs font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[#f4d58d]">
                <Zap className="h-3.5 w-3.5 text-[#e5b963]" />
                <span>{profile.inventorySnapshot.resourcesSummary.metalScrap} Scrap</span>
              </span>
              <span className="h-3.5 w-px bg-white/15" />
              <span className="text-sky-300">
                {profile.inventorySnapshot.resourcesSummary.cleanWater} Water
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onProceedToMenu();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] hover:from-[#3b82f6] hover:to-[#2563eb] border border-sky-400/45 px-3.5 sm:px-4 py-2 text-xs font-display font-bold text-white shadow-[0_0_20px_rgba(37,99,235,0.35)] cursor-pointer whitespace-nowrap"
            >
              <span>{isOnboardingGate ? 'Enter Game Menu' : 'Main Menu'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {onClose && !isOnboardingGate && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Survivor Profile"
                className="rounded-xl p-2 bg-white/[0.04] border border-white/12 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            )}
          </div>
        </header>

        {/* BODY CONTAINER: Left Sidebar + Main Workspace */}
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
          {/* LEFT NAVIGATION SIDEBAR (Desktop Vertical Rail / Mobile Compact Scroller) */}
          <aside className="flex lg:w-56 xl:w-60 shrink-0 flex-row lg:flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#38bdf8]/20 bg-[#050914]/95">
            <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto p-2.5 sm:p-3 flex-1">
              {SIDEBAR_TABS.map((item) => {
                const active = normalizedActiveTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      setActiveTab(item.id);
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all text-left ${
                      active
                        ? 'bg-gradient-to-r from-[#2563eb]/45 to-[#0284c7]/25 text-white border border-sky-400/50 shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                        : 'text-slate-300 border border-transparent hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <span className={active ? 'text-sky-300' : 'text-slate-400'}>{item.icon}</span>
                    <span>{item.label}</span>
                    {item.id === 'security' && user.isGuest && (
                      <span className="ml-auto rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-mono text-amber-300">
                        GUEST
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden lg:flex flex-col gap-2 border-t border-[#38bdf8]/15 p-3">
              {onOpenAccountPortal && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenAccountPortal();
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-indigo-400/35 bg-indigo-500/12 hover:bg-indigo-500/22 py-2.5 px-3 text-xs font-semibold text-indigo-200 cursor-pointer transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Switch Account</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onProceedToMenu();
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#38bdf8]/35 bg-[#091224] hover:bg-[#0f1d38] py-2.5 px-3 text-xs font-semibold text-sky-200 cursor-pointer transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Menu</span>
              </button>
            </div>
          </aside>

          {/* MAIN WORKSPACE COLUMN */}
          <main className="flex-1 min-w-0 overflow-y-auto p-3.5 sm:p-5 lg:p-6">
            {/* Feedback Banners */}
            {(errorMsg || statusMsg) && (
              <div className="mb-4 flex flex-col gap-2">
                {errorMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/75 px-4 py-2.5 text-xs text-rose-200">
                    <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}
                {statusMsg && (
                  <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/60 px-4 py-2.5 text-xs text-emerald-200">
                    {statusMsg}
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 1: OVERVIEW (Matches Mockup file_00000000ebf8821186994c3e) */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'overview' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* Left Atmospheric Survivor Portrait Column */}
                <div className="xl:col-span-3 flex flex-col gap-4">
                  <div className="relative overflow-hidden rounded-2xl border border-[#38bdf8]/30 bg-[#050a14] aspect-[3/4] max-h-[420px] xl:max-h-none w-full">
                    <img
                      src={survivorAvatarVanguard}
                      alt={profile.username}
                      className="h-full w-full object-cover object-top"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050a14] via-transparent to-[#050a14]/35"
                    />
                    {/* Sanctuary Insignia Tag Top Left */}
                    <div className="absolute top-3 left-3 flex items-center gap-2 rounded-lg border border-white/15 bg-[#050a14]/80 backdrop-blur px-2.5 py-1 text-[10px] font-mono text-sky-200">
                      <Shield className="h-3 w-3 text-[#e5b963]" />
                      <span>
                        {AVATAR_OPTIONS.find((a) => a.id === avatarDraft)?.label || 'Vanguard Recon'}
                      </span>
                    </div>

                    {/* Change Avatar Button (Matches Mockup Bottom Center) */}
                    <div className="absolute bottom-3 left-3 right-3 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAvatarPicker((v) => !v)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#070d1b]/90 hover:border-sky-400/60 py-2.5 px-3 text-xs font-semibold text-white backdrop-blur cursor-pointer transition-colors"
                      >
                        <Camera className="h-3.5 w-3.5 text-sky-300" />
                        <span>Change Avatar</span>
                      </button>
                    </div>
                  </div>

                  {showAvatarPicker && (
                    <div className="rounded-2xl border border-[#38bdf8]/30 bg-[#070d1c] p-3.5 flex flex-col gap-2.5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-sky-300">
                        Select Insignia Class
                      </div>
                      <select
                        value={avatarDraft}
                        onChange={(e) => setAvatarDraft(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#040710] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      >
                        {AVATAR_OPTIONS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label} — {a.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSaveOverview}
                        className="rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        Apply Avatar Insignia
                      </button>
                    </div>
                  )}
                </div>

                {/* Main Right Hero + KPIs + Statistics + Base + Achievements */}
                <div className="xl:col-span-9 flex flex-col gap-4 min-w-0">
                  {user.isGuest && (
                    <div className="rounded-2xl border border-amber-500/45 bg-amber-950/30 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-amber-300">
                          Temporary Guest Session ({user.userId})
                        </div>
                        <p className="text-xs text-amber-100/80 mt-0.5">
                          Guest saves stay local to this guest session. Upgrade to save permanently with a unique 256-digit credential.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('security')}
                        className="lsr-cta-gold rounded-xl px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Upgrade Account
                      </button>
                    </div>
                  )}

                  {/* Top Identity Banner Card + Survival Base Column */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Identity & Level Card */}
                    <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
                      <div className="rounded-2xl border border-[#38bdf8]/30 bg-[#081020]/90 p-4 sm:p-5 flex flex-col gap-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0">
                            {/* Hex/Shield Level Badge Frame */}
                            <div className="relative shrink-0">
                              <img
                                src={survivorAvatarVanguard}
                                alt={profile.username}
                                className="h-16 w-16 rounded-2xl border-2 border-sky-400/65 object-cover object-top shadow-[0_0_22px_rgba(56,189,248,0.28)]"
                              />
                              <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-[#e5b963]/65 bg-[#090d16] px-2 py-0.5 text-[10px] font-display font-extrabold text-[#f4d58d] whitespace-nowrap">
                                Lv. {profile.level}
                              </span>
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-wide truncate">
                                  {profile.username}
                                </h2>
                                {user.isGuest ? (
                                  <span className="rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                    Guest
                                  </span>
                                ) : (
                                  <span
                                    title="Registered Verified Survivor"
                                    className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-500 text-white shrink-0"
                                  >
                                    <Check className="h-3 w-3 stroke-[3]" />
                                  </span>
                                )}
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300">
                                <span>Survivor ID: {user.userId}</span>
                                <button
                                  type="button"
                                  onClick={handleCopyUserId}
                                  title="Copy Survivor ID"
                                  className="inline-flex items-center gap-1 rounded bg-white/8 hover:bg-white/15 px-1.5 py-0.5 text-[10px] text-sky-300 cursor-pointer"
                                >
                                  {copiedUserId ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                                  <span>{copiedUserId ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>

                              <div className="mt-1 flex items-center gap-2 text-[11px] text-emerald-400">
                                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#22c55e]" />
                                <span>Online · Session Active</span>
                              </div>
                            </div>
                          </div>

                          {/* Account Type & Member Since */}
                          <div className="grid grid-cols-2 sm:grid-cols-1 gap-2 sm:text-right border-t sm:border-t-0 sm:border-l border-white/10 pt-3 sm:pt-0 sm:pl-4 shrink-0">
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                Account Type
                              </div>
                              <div className="text-xs font-bold text-[#f4d58d] mt-0.5">
                                {user.isGuest ? 'Temporary Guest' : 'Registered Survivor'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                Member Since
                              </div>
                              <div className="text-xs font-semibold text-white mt-0.5">
                                {memberSinceLabel}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Bio & Designation Row with Edit Button */}
                        <div className="border-t border-white/10 pt-3">
                          {isEditingIdentity ? (
                            <div className="flex flex-col gap-2.5 text-xs">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <input
                                  type="text"
                                  value={designationDraft}
                                  onChange={(e) => setDesignationDraft(e.target.value)}
                                  maxLength={48}
                                  placeholder="Callsign Designation"
                                  className="rounded-xl border border-sky-400/35 bg-[#040812] px-3 py-2 text-white focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={bioDraft}
                                  onChange={(e) => setBioDraft(e.target.value)}
                                  maxLength={180}
                                  placeholder="Survivor Motto / Bio"
                                  className="rounded-xl border border-sky-400/35 bg-[#040812] px-3 py-2 text-white focus:outline-none"
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setIsEditingIdentity(false)}
                                  className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={handleSaveOverview}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] px-3.5 py-1.5 font-bold text-white cursor-pointer"
                                >
                                  <Save className="h-3.5 w-3.5" />
                                  <span>Save</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <span className="font-semibold text-sky-300">{profile.designation}</span>
                                <span className="mx-2 text-slate-500">·</span>
                                <span className="italic text-slate-300">{profile.bio}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setIsEditingIdentity(true)}
                                title="Edit Designation & Bio"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Level & XP Bar */}
                      <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 tabular-nums">
                        <div className="flex items-baseline gap-2 shrink-0">
                          <span className="text-xs text-slate-400 font-semibold">Level</span>
                          <span className="font-display text-lg font-extrabold text-white">
                            {profile.level}
                          </span>
                        </div>
                        <div className="flex-1 h-2.5 rounded-full bg-[#040710] border border-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#2563eb] via-[#38bdf8] to-[#22d3ee]"
                            style={{ width: `${xpPct}%` }}
                          />
                        </div>
                        <div className="text-xs font-mono text-slate-300 shrink-0">
                          {profile.xp.toLocaleString()} / {profile.xpToNextLevel.toLocaleString()} XP
                        </div>
                      </div>

                      {/* 4 KPI Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                        <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-3.5 text-center">
                          <Zap className="mx-auto h-4 w-4 text-[#e5b963] mb-1.5" />
                          <div className="font-display text-lg font-extrabold text-white">
                            {profile.inventorySnapshot.resourcesSummary.metalScrap.toLocaleString()}
                          </div>
                          <div className="text-[11px] text-slate-400">Scrap Credits</div>
                        </div>
                        <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-3.5 text-center">
                          <Swords className="mx-auto h-4 w-4 text-sky-400 mb-1.5" />
                          <div className="font-display text-lg font-extrabold text-white">
                            {profile.statistics.missionsCompleted}
                          </div>
                          <div className="text-[11px] text-slate-400">Missions Done</div>
                        </div>
                        <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-3.5 text-center">
                          <Award className="mx-auto h-4 w-4 text-[#f4d58d] mb-1.5" />
                          <div className="font-display text-lg font-extrabold text-white">
                            {earnedAchievementIds.size}
                          </div>
                          <div className="text-[11px] text-slate-400">Achievements</div>
                        </div>
                        <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-3.5 text-center">
                          <Clock className="mx-auto h-4 w-4 text-cyan-400 mb-1.5" />
                          <div className="font-display text-lg font-extrabold text-white">
                            {formatPlaytime(profile.statistics.totalPlaytimeSeconds)}
                          </div>
                          <div className="text-[11px] text-slate-400">Playtime</div>
                        </div>
                      </div>
                    </div>

                    {/* Right Column Top: Survival Base Preview Card */}
                    <div className="lg:col-span-4 rounded-2xl border border-[#38bdf8]/30 bg-[#081020]/90 p-4 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-white">Survival Base</span>
                        <span className="text-[10px] font-mono text-emerald-400">
                          {profile.survivalProgression.basePowerKw} kW
                        </span>
                      </div>
                      <div className="relative overflow-hidden rounded-xl border border-white/10 aspect-[4/3] bg-[#040710]">
                        <img
                          src={bannerCommandVista}
                          alt="Aurelion Sanctuary"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050a14] via-transparent to-transparent" />
                        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-white truncate">
                            {profile.survivalProgression.aurelionFloor}
                          </span>
                          <span className="font-mono text-sky-300 shrink-0">
                            {profile.survivalProgression.waterReservePct}% H2O
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onStartNewGame}
                        className="w-full rounded-xl bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] hover:from-[#3b82f6] hover:to-[#2563eb] py-2.5 text-xs font-display font-bold text-white cursor-pointer"
                      >
                        Deploy Into Sanctuary
                      </button>
                    </div>
                  </div>

                  {/* Lower Row: Survival Statistics Donut + Achievements + Recent Activity + Account Security */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Survival Statistics + Donut Ring */}
                    <div className="lg:col-span-6 rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-4 sm:p-5 flex flex-col justify-between gap-4 tabular-nums">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <h3 className="font-display text-sm font-bold text-white">Survival Statistics</h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('statistics')}
                          className="text-[11px] font-mono text-sky-300 hover:underline cursor-pointer"
                        >
                          Full Telemetry →
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <div className="flex flex-col gap-2.5 text-xs flex-1">
                          <div className="flex items-center justify-between border-b border-white/8 pb-1.5">
                            <span className="text-slate-400">Infected Neutralized</span>
                            <span className="font-mono font-bold text-sky-300">
                              {profile.statistics.zombiesDefeated.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-b border-white/8 pb-1.5">
                            <span className="text-slate-400">Highest Day Reached</span>
                            <span className="font-mono font-bold text-white">
                              Day {profile.statistics.highestDay}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-b border-white/8 pb-1.5">
                            <span className="text-slate-400">Precision Headshots</span>
                            <span className="font-mono font-bold text-[#f4d58d]">
                              {profile.statistics.headshots.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Bosses Defeated</span>
                            <span className="font-mono font-bold text-emerald-400">
                              {profile.statistics.bossesDefeated}
                            </span>
                          </div>
                        </div>

                        {/* Circular Survival Vitals Ring */}
                        <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
                          <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                            <circle
                              cx="50"
                              cy="50"
                              r={donutRadius}
                              fill="transparent"
                              stroke="rgba(255,255,255,0.08)"
                              strokeWidth="10"
                            />
                            <circle
                              cx="50"
                              cy="50"
                              r={donutRadius}
                              fill="transparent"
                              stroke="#22c55e"
                              strokeWidth="10"
                              strokeLinecap="round"
                              strokeDasharray={donutCirc}
                              strokeDashoffset={donutDashOffset}
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="font-display text-lg font-extrabold text-white">
                              {survivalRatePct}%
                            </span>
                            <span className="text-[10px] text-slate-400">Readiness</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Achievements Showcase Card */}
                    <div className="lg:col-span-6 rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-4 sm:p-5 flex flex-col justify-between gap-3 tabular-nums">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <h3 className="font-display text-sm font-bold text-white">Achievements</h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('achievements')}
                          className="text-xs font-mono text-[#f4d58d] hover:underline cursor-pointer"
                        >
                          {earnedAchievementIds.size} / {ACHIEVEMENTS.length} Unlocked →
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-2.5">
                        {ACHIEVEMENTS.slice(0, 4).map((ach) => {
                          const unlocked = earnedAchievementIds.has(ach.id);
                          return (
                            <button
                              key={ach.id}
                              type="button"
                              onClick={() => setActiveTab('achievements')}
                              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors cursor-pointer ${
                                unlocked
                                  ? 'border-[#e5b963]/55 bg-[#e5b963]/12 text-[#f4d58d]'
                                  : 'border-white/10 bg-[#050914] text-slate-500'
                              }`}
                            >
                              <Award
                                className={`h-5 w-5 ${unlocked ? 'text-[#f4d58d]' : 'text-slate-600'}`}
                              />
                              <span className="text-[10px] font-semibold leading-tight line-clamp-2">
                                {ach.title}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#2563eb] via-[#a855f7] to-[#e5b963]"
                          style={{
                            width: `${Math.max(
                              6,
                              Math.round((earnedAchievementIds.size / Math.max(1, ACHIEVEMENTS.length)) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Recent Activity Card */}
                    <div className="lg:col-span-6 rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-4 sm:p-5 flex flex-col gap-3">
                      <h3 className="font-display text-sm font-bold text-white border-b border-white/10 pb-2">
                        Recent Activity
                      </h3>
                      <div className="flex flex-col gap-2 text-xs">
                        {recentActivityItems.map((act) => (
                          <div
                            key={act.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#050914] px-3 py-2"
                          >
                            <span className="text-slate-200 truncate">{act.title}</span>
                            <span className="font-mono text-[10px] text-slate-400 shrink-0">
                              {act.meta}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Quick Account Security Card */}
                    <div className="lg:col-span-6 rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-4 sm:p-5 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2">
                        <h3 className="font-display text-sm font-bold text-white">Account Security</h3>
                        <span className="text-[10px] font-mono text-emerald-400">
                          v{policyStatus.policyVersion} Policy Active
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/12 text-emerald-400">
                            <ShieldCheck className="h-6 w-6" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-emerald-300">
                              {user.isGuest ? 'Isolated Guest Token' : 'Cryptographically Secured'}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {sessions.length} active session{sessions.length === 1 ? '' : 's'} · Key v
                              {user.credentialVersion}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap sm:flex-col gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveTab('security')}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/12 hover:bg-sky-500/22 px-3 py-1.5 text-[11px] font-semibold text-sky-200 cursor-pointer"
                          >
                            <Lock className="h-3 w-3" />
                            <span>{user.isGuest ? 'Upgrade Guest' : 'Manage Security'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await logoutAllDevices();
                              onLoggedOut();
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/35 hover:bg-amber-900/45 px-3 py-1.5 text-[11px] font-semibold text-amber-200 cursor-pointer"
                          >
                            <LogOut className="h-3 w-3" />
                            <span>Log Out All Devices</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 2: STATISTICS                                              */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'statistics' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 tabular-nums">
                {[
                  { label: 'Survival Days', value: profile.statistics.survivalDays },
                  { label: 'Highest Day Reached', value: profile.statistics.highestDay },
                  { label: 'Total Playtime', value: formatPlaytime(profile.statistics.totalPlaytimeSeconds) },
                  { label: 'Missions Completed', value: profile.statistics.missionsCompleted },
                  { label: 'Infected Neutralized', value: profile.statistics.zombiesDefeated },
                  { label: 'Precision Headshots', value: profile.statistics.headshots },
                  { label: 'Bosses Defeated', value: profile.statistics.bossesDefeated },
                  { label: 'Stealth Takedowns', value: profile.statistics.stealthKills },
                  { label: 'Blood Moon Hordes', value: profile.statistics.hordesSurvived },
                  { label: 'Structures Built', value: profile.statistics.structuresBuilt },
                  { label: 'Resources Harvested', value: profile.statistics.resourcesHarvested },
                  { label: 'Wildlife Logged', value: profile.statistics.speciesLogged },
                  { label: 'Survivors Rescued', value: profile.statistics.survivorsRescued },
                  { label: 'Health Vitals', value: `${profile.statistics.health}%` },
                  { label: 'Hunger / Thirst', value: `${profile.statistics.hunger}% / ${profile.statistics.thirst}%` },
                  { label: 'Infection Level', value: `${profile.statistics.infection}%` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-[#38bdf8]/20 bg-[#081020]/90 p-4"
                  >
                    <div className="text-[11px] text-slate-400">{stat.label}</div>
                    <div className="mt-1 font-display text-lg font-bold text-[#f4d58d]">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 3: MISSION PROGRESS & STORY CHRONICLE                      */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'progression' && (
              <div className="flex flex-col gap-4 tabular-nums">
                <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-5 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <div className="text-xs font-mono text-[#e5b963]">
                        Day {profile.storyProgress.campaignDay} · Mission #{profile.storyProgress.missionNumber}
                      </div>
                      <h3 className="font-display text-base font-bold text-white mt-0.5">
                        {profile.storyProgress.missionTitle}
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-bold text-sky-300">
                      {profile.storyProgress.progressPercent}% Campaign Complete
                    </span>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-2">
                      Unlocked Sanctuary Facilities
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-mono text-[#f4d58d]">
                      {profile.storyProgress.unlockedFacilities.map((fac) => (
                        <span
                          key={fac}
                          className="rounded-lg border border-white/10 bg-[#040710] px-3 py-1"
                        >
                          {fac}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-2">
                      Recorded Story Decisions
                    </div>
                    {profile.storyProgress.storyDecisions.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        Major campaign decisions and ORION-9 outcomes recorded during your run will appear here.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {profile.storyProgress.storyDecisions.map((d) => (
                          <div
                            key={d.id}
                            className="rounded-xl border border-white/10 bg-[#040710] px-3.5 py-2.5 text-xs flex justify-between gap-2"
                          >
                            <span className="text-white font-semibold">
                              {d.title}: {d.choice}
                            </span>
                            <span className="font-mono text-slate-400">Day {d.day}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-[#38bdf8]/20 bg-[#081020]/90 p-5">
                    <h3 className="font-display text-sm font-bold text-white mb-4">
                      Core Survivor Attributes
                    </h3>
                    <div className="flex flex-col gap-3 text-xs">
                      {Object.entries(profile.survivalProgression.skills).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center justify-between border-b border-white/10 pb-2"
                        >
                          <span className="capitalize text-slate-300">{k}</span>
                          <span className="font-mono font-bold text-[#f4d58d]">Tier {v}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#38bdf8]/20 bg-[#081020]/90 p-5">
                    <h3 className="font-display text-sm font-bold text-white mb-4">
                      Sanctuary Compound &amp; Grid Status
                    </h3>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-slate-400">Active Game Mode</div>
                        <div className="font-semibold text-white capitalize mt-0.5">
                          {profile.survivalProgression.activeGameMode}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Difficulty Tier</div>
                        <div className="font-semibold text-white capitalize mt-0.5">
                          {profile.survivalProgression.activeDifficulty}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Sanctuary Power Grid</div>
                        <div className="font-mono font-bold text-emerald-400 mt-0.5">
                          {profile.survivalProgression.basePowerKw} kW
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Clean Water Reserve</div>
                        <div className="font-mono font-bold text-sky-400 mt-0.5">
                          {profile.survivalProgression.waterReservePct}%
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Rebirth NG+ Cycles</div>
                        <div className="font-mono font-bold text-[#f4d58d] mt-0.5">
                          {profile.survivalProgression.rebirthCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Aurelion Sector</div>
                        <div className="font-semibold text-white mt-0.5">
                          {profile.survivalProgression.aurelionFloor}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 4: INVENTORY                                               */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'inventory' && (
              <div className="flex flex-col gap-4 tabular-nums">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { label: 'Timber & Planks', val: profile.inventorySnapshot.resourcesSummary.wood },
                    { label: 'Stone', val: profile.inventorySnapshot.resourcesSummary.stone },
                    { label: 'Metal Scrap', val: profile.inventorySnapshot.resourcesSummary.metalScrap },
                    { label: 'Clean Water', val: profile.inventorySnapshot.resourcesSummary.cleanWater },
                    { label: 'Fuel Canisters', val: profile.inventorySnapshot.resourcesSummary.fuel },
                  ].map((r) => (
                    <div
                      key={r.label}
                      className="rounded-xl border border-[#38bdf8]/20 bg-[#081020]/90 p-3.5"
                    >
                      <div className="text-[11px] text-slate-400">{r.label}</div>
                      <div className="font-display text-lg font-bold text-[#f4d58d] mt-1">{r.val}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-[#38bdf8]/20 bg-[#081020]/90 p-5">
                    <h3 className="font-display text-sm font-bold text-white mb-3">
                      Equipped Gear &amp; Hotbar
                    </h3>
                    <div className="text-xs text-slate-300 mb-3">
                      Armor: <strong className="text-white">{profile.inventorySnapshot.equippedArmor}</strong> ·
                      Mask: <strong className="text-white">{profile.inventorySnapshot.equippedMask}</strong>
                    </div>
                    <div className="flex flex-col gap-1.5 text-xs">
                      {profile.inventorySnapshot.hotbar.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between rounded-lg border border-white/10 bg-[#040710] px-3 py-2"
                        >
                          <span>{item.name}</span>
                          <span className="font-mono text-[#f4d58d]">x{item.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#38bdf8]/20 bg-[#081020]/90 p-5">
                    <h3 className="font-display text-sm font-bold text-white mb-3">
                      Backpack Supplies
                    </h3>
                    <div className="flex flex-col gap-1.5 text-xs max-h-60 overflow-y-auto">
                      {profile.inventorySnapshot.backpack.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between rounded-lg border border-white/10 bg-[#040710] px-3 py-2"
                        >
                          <span>{item.name}</span>
                          <span className="font-mono text-slate-300">x{item.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 5: VEHICLES                                                */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'vehicles' && (
              <div className="flex flex-col gap-4 tabular-nums">
                <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-sky-300">Railway &amp; Fleet Assignment</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {profile.vehiclesSnapshot.activeVehicle || 'On Foot · Sanctuary Compound'}
                    </div>
                  </div>
                  <div className="text-xs text-slate-300">
                    Active Rail Ticket:{' '}
                    <span className="font-mono text-[#f4d58d]">
                      {profile.vehiclesSnapshot.activeRailwayTicket || 'None'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {profile.vehiclesSnapshot.garageVehicles.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-2xl border border-[#38bdf8]/20 bg-[#081020]/90 p-4 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-white">{v.name}</span>
                        <span className="text-[11px] font-mono text-sky-300">{v.status}</span>
                      </div>
                      <div className="text-xs font-mono text-slate-400">
                        Hull Integrity: {v.integrity}% · Fuel Reserve: {v.fuel}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 6: COMPANIONS                                              */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'friends' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {profile.friends.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-[#38bdf8]/20 bg-[#081020]/90 p-4 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-white">{f.name}</span>
                      <span className="font-mono text-[11px] text-[#f4d58d]">
                        Bond Lv. {f.bondLevel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-300">{f.role}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {f.status} · {f.location}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 7: ACHIEVEMENTS                                            */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'achievements' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                {ACHIEVEMENTS.map((ach) => {
                  const earned = earnedAchievementIds.has(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-2 ${
                        earned
                          ? 'border-[#e5b963]/50 bg-[#e5b963]/10'
                          : 'border-[#38bdf8]/15 bg-[#081020]/85 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-white">{ach.title}</span>
                        <span
                          className={`font-mono text-[11px] ${
                            earned ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {earned ? 'Unlocked' : `Target ${ach.target}`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{ach.description}</p>
                      <div className="text-[11px] font-mono text-[#f4d58d]">
                        Reward: {ach.rewardLabel}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 8: SAVE SLOTS                                              */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'saves' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-400">
                    {user.isGuest
                      ? 'Temporary guest checkpoints are isolated exclusively to this guest session.'
                      : `Private SQLite save slots bound exclusively to ${user.username} (${user.userId}).`}
                  </div>
                  <button
                    type="button"
                    onClick={onStartNewGame}
                    className="rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    New World Save
                  </button>
                </div>

                {saveSlots.length === 0 ? (
                  <div className="rounded-2xl border border-[#38bdf8]/20 bg-[#081020]/90 p-10 text-center text-xs text-slate-400">
                    No save slots recorded for this Survivor account yet. Start a New Game or save during gameplay.
                  </div>
                ) : (
                  saveSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-[#38bdf8]/20 bg-[#081020]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        {renamingSlotId === slot.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              maxLength={80}
                              className="rounded-lg border border-sky-400 bg-[#040710] px-2.5 py-1 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await renameSaveSlot(slot.id, renameDraft);
                                  setRenamingSlotId(null);
                                  await refreshSlots();
                                  setStatusMsg('Save slot renamed.');
                                } catch (err: any) {
                                  setErrorMsg(err?.message || 'Rename failed.');
                                }
                              }}
                              className="rounded-lg bg-[#2563eb] px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingSlotId(null)}
                              className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="font-bold text-sm text-white truncate">{slot.name}</div>
                        )}
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-1">
                          Day {slot.dayCount} · {slot.difficulty} · {slot.gameMode} ·{' '}
                          {new Date(slot.timestamp).toLocaleString()}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLoadSaveSlot(slot.id)}
                          className="rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingSlotId(slot.id);
                            setRenameDraft(slot.name);
                          }}
                          title="Rename Save"
                          className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadSaveSlotJson(slot.id)}
                          title="Export Save JSON"
                          className="rounded-lg p-2 text-slate-400 hover:text-[#f4d58d] hover:bg-white/10 cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSave(slot)}
                          title="Delete Save"
                          className="rounded-lg p-2 text-slate-400 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}

                {confirmDeleteSave && (
                  <div className="rounded-xl border border-rose-500/45 bg-rose-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-rose-200">
                      Permanently delete save slot <strong>{confirmDeleteSave.name}</strong>?
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSaveSlot(confirmDeleteSave.id);
                          setConfirmDeleteSave(null);
                          await refreshSlots();
                          setStatusMsg('Save slot deleted.');
                        }}
                        className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSave(null)}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 9: ACCOUNT SECURITY                                        */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'security' && (
              <div className="flex flex-col gap-5">
                {/* One-Time Key Reveal Banner */}
                {rotatedKeyOnce && (
                  <div className="rounded-2xl border border-amber-500/50 bg-amber-950/35 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <span className="font-display text-sm font-bold text-amber-300">
                        New 256-Digit Cryptographic Credential (Shown Once)
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await safeCopyText(rotatedKeyOnce);
                            if (ok) {
                              setCopiedRotatedKey(true);
                              setTimeout(() => setCopiedRotatedKey(false), 2000);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#081020] px-3 py-1.5 text-xs text-white cursor-pointer"
                        >
                          {copiedRotatedKey ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedRotatedKey ? 'Copied' : 'Copy 256 Digits'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadCredentialBackupFile({
                              userId: user.userId,
                              username: user.username,
                              email: user.email,
                              credential256: rotatedKeyOnce,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5b963]/40 bg-[#e5b963]/15 px-3 py-1.5 text-xs text-[#f4d58d] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download Backup</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-amber-100/85 mb-2.5">
                      High-entropy CSPRNG bearer recovery secret (~850 bits entropy). Only a salted scrypt hash is persisted server-side.
                    </p>

                    <div className="rounded-lg border border-white/10 bg-[#040710] p-3 font-mono text-[11px] leading-6 text-[#f4d58d] break-all select-all tabular-nums">
                      {rotatedKeyOnce.match(/.{1,16}/g)?.join(' ')}
                    </div>

                    {!backupConfirmedOnce && (
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleConfirmRotatedBackup}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Confirm Saved Backup</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Guest Upgrade Form (Includes Email + Username + Password) */}
                {user.isGuest && (
                  <form
                    onSubmit={handleUpgradeGuest}
                    className="rounded-2xl border border-[#e5b963]/40 bg-[#e5b963]/8 p-5 flex flex-col gap-3"
                  >
                    <h3 className="font-display text-sm font-bold text-[#f4d58d]">
                      Upgrade Guest to Permanent Survivor Account
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="email"
                          required
                          maxLength={160}
                          value={upgradeEmail}
                          onChange={(e) => setUpgradeEmail(e.target.value)}
                          placeholder="Email address"
                          className="w-full rounded-xl border border-white/15 bg-[#040710] pl-8 pr-3 py-2.5 text-white focus:border-[#e5b963] focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={32}
                        value={upgradeUsername}
                        onChange={(e) => setUpgradeUsername(e.target.value)}
                        placeholder="New permanent username"
                        className="rounded-xl border border-white/15 bg-[#040710] px-3 py-2.5 text-white focus:border-[#e5b963] focus:outline-none"
                      />
                      <div className="relative">
                        <input
                          type={showUpgradePass ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={128}
                          value={upgradePassword}
                          onChange={(e) => setUpgradePassword(e.target.value)}
                          placeholder="Password (min 8 chars)"
                          className="w-full rounded-xl border border-white/15 bg-[#040710] px-3 py-2.5 pr-9 text-white focus:border-[#e5b963] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowUpgradePass((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        >
                          {showUpgradePass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={upgradeTransferProgress}
                        onChange={(e) => setUpgradeTransferProgress(e.target.checked)}
                      />
                      <span>Transfer temporary guest saves and statistics to the new account</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={upgradeConfirm}
                        onChange={(e) => setUpgradeConfirm(e.target.checked)}
                      />
                      <span>
                        I confirm converting this temporary guest session into a registered account
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={busy || !upgradeConfirm}
                        className="lsr-cta-gold rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-45 cursor-pointer"
                      >
                        Upgrade &amp; Generate 256-Digit Credential
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const snap = await rotateGuestSession();
                          if (snap.user && snap.profile) {
                            onUserUpgraded(snap.user, snap.profile);
                            setStatusMsg('Temporary guest session burned and rotated.');
                            await refreshSlots();
                          }
                        }}
                        className="rounded-xl border border-white/15 bg-[#081020] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Burn &amp; Reset Guest Session
                      </button>
                    </div>
                  </form>
                )}

                {/* Active Sessions Manager */}
                <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-white">Active Device Sessions</h3>
                      <div className="text-[11px] font-mono text-slate-400">
                        Session Version v{user.sessionVersion} · SHA-256 token hashes · HttpOnly Cookies
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await rotateActiveSession();
                          setSessions(res.activeSessions);
                          setStatusMsg('Current session token rotated cleanly.');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/12 px-3 py-2 text-xs text-sky-200 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Rotate Session</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await logoutAllDevices();
                          onLoggedOut();
                        }}
                        className="rounded-xl border border-amber-500/45 bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                      >
                        Log Out All Devices
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await logoutCurrentSession();
                          onLoggedOut();
                        }}
                        className="rounded-xl border border-rose-500/45 bg-rose-950/45 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/55 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {sessions.map((s) => (
                      <div
                        key={s.sessionId}
                        className="rounded-xl border border-white/10 bg-[#040710] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">
                            {s.deviceLabel} {s.isCurrent ? '(Current Session)' : ''}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {s.sessionId} · Last seen {new Date(s.lastSeenAt).toLocaleString()} · Expires{' '}
                            {new Date(s.expiresAt).toLocaleDateString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await revokeSessionById(s.sessionId);
                            if (res.revokedCurrentSession) {
                              onLoggedOut();
                            } else {
                              setSessions(res.activeSessions);
                              setStatusMsg('Session revoked.');
                            }
                          }}
                          className="rounded-lg border border-rose-500/35 bg-rose-950/35 hover:bg-rose-900/45 px-3 py-1.5 text-xs text-rose-300 cursor-pointer"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Credential History Audit */}
                {!user.isGuest && credHistory.length > 0 && (
                  <div className="rounded-2xl border border-[#38bdf8]/20 bg-[#081020]/90 p-5 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-white">
                        256-Digit Credential Audit History
                      </h3>
                      <span className="text-[11px] font-mono text-emerald-400">
                        {user.backupConfirmedAt
                          ? `Backup confirmed ${new Date(user.backupConfirmedAt).toLocaleDateString()}`
                          : 'Salted scrypt hashes only'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 text-xs">
                      {credHistory.map((h) => (
                        <div
                          key={h.historyId}
                          className="rounded-xl border border-white/10 bg-[#040710] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${
                                h.eventType === 'revoked'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {h.eventType}
                            </span>
                            <span className="text-white">Credential v{h.credentialVersion}</span>
                            <span className="text-slate-400">salt:{h.fingerprintPrefix}…</span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {new Date(h.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sensitive Credential Rotation & Deletion */}
                {!user.isGuest && (
                  <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-5 flex flex-col gap-4">
                    <div>
                      <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                        <KeyRound className="h-4 w-4 text-[#e5b963]" />
                        <span>Sensitive Security Actions (Reauthentication Required)</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Enter your current password or 256-digit Account Credential below before rotating credentials or deleting your account.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <input
                        type="password"
                        value={reauthPassword}
                        onChange={(e) => setReauthPassword(e.target.value)}
                        placeholder="Current password for reauth"
                        className="rounded-xl border border-white/15 bg-[#040710] px-3 py-2.5 text-white focus:border-sky-400 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={reauthKey}
                        onChange={(e) => setReauthKey(e.target.value)}
                        placeholder="Or current 256-digit Account Credential"
                        className="rounded-xl border border-white/15 bg-[#040710] px-3 py-2.5 font-mono text-white focus:border-sky-400 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                      <div className="flex flex-col gap-2">
                        <div className="text-xs font-semibold text-white">Change Account Password</div>
                        <div className="relative">
                          <input
                            type={showNewPass ? 'text' : 'password'}
                            value={newPasswordInput}
                            onChange={(e) => setNewPasswordInput(e.target.value)}
                            placeholder="New password (min 8 chars)"
                            className="w-full rounded-xl border border-white/15 bg-[#040710] px-3 py-2 pr-9 text-xs text-white focus:border-sky-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPass((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                          >
                            {showNewPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy || !newPasswordInput}
                          onClick={handleChangePassword}
                          className="rounded-xl border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
                        >
                          Update Password &amp; Rotate Sessions
                        </button>
                      </div>

                      <div className="flex flex-col gap-2 justify-between">
                        <div>
                          <div className="text-xs font-semibold text-white">
                            Rotate 256-Digit Account Credential
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Invalidates your previous 256-digit credential immediately and generates a fresh one shown once.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleRotateKey}
                          className="lsr-cta-gold rounded-xl py-2 text-xs font-bold cursor-pointer disabled:opacity-45"
                        >
                          Rotate 256-Digit Credential
                        </button>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-rose-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-rose-300">
                        <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
                        <span>Permanently delete account, profile, sessions, and saves:</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={deletePhrase}
                          onChange={(e) => setDeletePhrase(e.target.value)}
                          placeholder="Type DELETE"
                          className="w-28 rounded-xl border border-rose-500/40 bg-[#040710] px-3 py-2 text-xs font-mono text-rose-200 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={busy || deletePhrase.trim() !== 'DELETE'}
                          onClick={handleDeleteAccount}
                          className="rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          Delete Account
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {onOpenAccountPortal && (
                    <button
                      type="button"
                      onClick={onOpenAccountPortal}
                      className="text-xs text-sky-300 hover:underline cursor-pointer"
                    >
                      Open User Account Login / Switcher
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenPrivacyPolicy}
                    className="text-xs text-[#f4d58d] hover:underline cursor-pointer"
                  >
                    View Privacy Policy &amp; Terms (v{policyStatus.policyVersion})
                  </button>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 10: SETTINGS                                               */}
            {/* ============================================================== */}
            {normalizedActiveTab === 'settings' && (
              <div className="rounded-2xl border border-[#38bdf8]/25 bg-[#081020]/90 p-5 flex flex-col gap-4 text-xs">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="font-display text-sm font-bold text-white">
                    Account-Synced Preferences
                  </h3>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await updateSurvivorProfile({ settings: profile.settings });
                        onProfileUpdated(res.profile, sessions);
                        setStatusMsg('Account preferences synced.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Save Preferences
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-300">Master Volume</span>
                      <span className="font-mono text-[#f4d58d]">
                        {Math.round(profile.settings.masterVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={profile.settings.masterVolume}
                      onChange={(e) =>
                        onProfileUpdated({
                          ...profile,
                          settings: { ...profile.settings, masterVolume: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-300">Field of View</span>
                      <span className="font-mono text-[#f4d58d]">
                        {profile.settings.fieldOfView}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min="55"
                      max="100"
                      step="1"
                      value={profile.settings.fieldOfView}
                      onChange={(e) =>
                        onProfileUpdated({
                          ...profile,
                          settings: {
                            ...profile.settings,
                            fieldOfView: parseInt(e.target.value, 10),
                          },
                        })
                      }
                      className="w-full cursor-pointer"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profile.settings.lowHeatSaver}
                      onChange={(e) =>
                        onProfileUpdated({
                          ...profile,
                          settings: { ...profile.settings, lowHeatSaver: e.target.checked },
                        })
                      }
                    />
                    <span>Aurelian Low Heat / Mobile Saver Mode</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profile.settings.showCoordinates}
                      onChange={(e) =>
                        onProfileUpdated({
                          ...profile,
                          settings: { ...profile.settings, showCoordinates: e.target.checked },
                        })
                      }
                    />
                    <span>Display WGS-84 &amp; World Coordinates</span>
                  </label>
                </div>

                <div className="border-t border-white/10 pt-3 flex items-center justify-between">
                  <span className="text-slate-400">
                    Privacy Charter Accepted: <strong className="text-emerald-400">v{policyStatus.policyVersion}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenPrivacyPolicy}
                    className="inline-flex items-center gap-1.5 text-sky-300 hover:underline cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Review Privacy Policy</span>
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
