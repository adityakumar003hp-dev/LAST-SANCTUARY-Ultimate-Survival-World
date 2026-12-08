import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Backpack,
  BookOpen,
  Car,
  Check,
  Copy,
  Download,
  Edit3,
  FolderOpen,
  KeyRound,
  LogOut,
  RefreshCw,
  Save,
  Shield,
  ShieldAlert,
  Sliders,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../data/achievements';
import type {
  ActiveSessionInfo,
  AuthUser,
  PolicyStatus,
  SurvivorProfileData,
} from '../types/auth';
import type { SaveSlotMetadata } from '../types/game';
import {
  changePasswordWithReauth,
  deleteAccountWithReauth,
  fetchSurvivorProfile,
  logoutAllDevices,
  logoutCurrentSession,
  revokeSessionById,
  rotateAccountKeyWithReauth,
  rotateActiveSession,
  rotateGuestSession,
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
  user: AuthUser;
  profile: SurvivorProfileData;
  activeSessions: ActiveSessionInfo[];
  policyStatus: PolicyStatus;
  onProfileUpdated: (nextProfile: SurvivorProfileData, nextSessions?: ActiveSessionInfo[]) => void;
  onUserUpgraded: (nextUser: AuthUser, nextProfile: SurvivorProfileData) => void;
  onLoggedOut: () => void;
  onProceedToMenu: () => void;
  onLoadSaveSlot: (slotId: string) => void;
  onStartNewGame: () => void;
  onOpenPrivacyPolicy: () => void;
  onClose?: () => void;
}

const AVATAR_OPTIONS = [
  { id: 'aurelion_crest', label: 'Aurelion Crest' },
  { id: 'vanguard_wolf', label: 'Vanguard Recon' },
  { id: 'orion_specialist', label: 'ORION Specialist' },
  { id: 'rail_engineer', label: 'Rail Engineer' },
];

const TAB_ITEMS: Array<{ id: ProfileTabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <UserCheck className="h-3.5 w-3.5" /> },
  { id: 'statistics', label: 'Statistics', icon: <Activity className="h-3.5 w-3.5" /> },
  { id: 'progression', label: 'Progression', icon: <TrendingUp className="h-3.5 w-3.5" /> },
  { id: 'story', label: 'Story', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'inventory', label: 'Inventory', icon: <Backpack className="h-3.5 w-3.5" /> },
  { id: 'vehicles', label: 'Vehicles', icon: <Car className="h-3.5 w-3.5" /> },
  { id: 'achievements', label: 'Achievements', icon: <Award className="h-3.5 w-3.5" /> },
  { id: 'saves', label: 'Save Slots', icon: <FolderOpen className="h-3.5 w-3.5" /> },
  { id: 'friends', label: 'Companions', icon: <Users className="h-3.5 w-3.5" /> },
  { id: 'security', label: 'Account Security', icon: <Shield className="h-3.5 w-3.5" /> },
  { id: 'settings', label: 'Settings', icon: <Sliders className="h-3.5 w-3.5" /> },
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
  user,
  profile,
  activeSessions,
  policyStatus,
  onProfileUpdated,
  onUserUpgraded,
  onLoggedOut,
  onProceedToMenu,
  onLoadSaveSlot,
  onStartNewGame,
  onOpenPrivacyPolicy,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTabId>('overview');
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>(activeSessions);
  const [saveSlots, setSaveSlots] = useState<SaveSlotMetadata[]>([]);

  // Overview Editing
  const [bioDraft, setBioDraft] = useState(profile.bio);
  const [designationDraft, setDesignationDraft] = useState(profile.designation);
  const [avatarDraft, setAvatarDraft] = useState(profile.avatar);

  // Save Rename / Delete
  const [renamingSlotId, setRenamingSlotId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteSave, setConfirmDeleteSave] = useState<SaveSlotMetadata | null>(null);

  // Security Operations
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthKey, setReauthKey] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [rotatedKeyOnce, setRotatedKeyOnce] = useState<string | null>(null);
  const [copiedRotatedKey, setCopiedRotatedKey] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');

  // Guest Upgrade Form
  const [upgradeUsername, setUpgradeUsername] = useState('');
  const [upgradePassword, setUpgradePassword] = useState('');
  const [upgradeConfirm, setUpgradeConfirm] = useState(false);
  const [upgradeTransferProgress, setUpgradeTransferProgress] = useState(true);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSessions(activeSessions);
  }, [activeSessions]);

  useEffect(() => {
    setBioDraft(profile.bio);
    setDesignationDraft(profile.designation);
    setAvatarDraft(profile.avatar);
  }, [profile]);

  useEffect(() => {
    if (!isOpen) return;
    getAllSaveSlots().then(setSaveSlots).catch(() => {});
    fetchSurvivorProfile()
      .then((res) => {
        onProfileUpdated(res.profile, res.activeSessions);
        setSessions(res.activeSessions);
      })
      .catch(() => {});
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;

  const refreshSlots = async () => {
    const list = await getAllSaveSlots();
    setSaveSlots(list);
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
      setStatusMsg('Survivor identity saved.');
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
      setReauthPassword('');
      setReauthKey('');
      soundEngine.playBuildSnap();
      setStatusMsg('256-digit Account Key rotated. Copy it now—it will only appear once.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Key rotation failed.');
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
      setStatusMsg('Password updated and other sessions revoked.');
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
        username: upgradeUsername.trim(),
        password: upgradePassword,
        confirmGuestTransfer: upgradeConfirm,
        transferProgress: upgradeTransferProgress,
      });
      setRotatedKeyOnce(res.accountKeyOnce);
      if (res.user) {
        onUserUpgraded(res.user, res.profile);
      }
      soundEngine.playBuildSnap();
      setStatusMsg('Upgraded to permanent Survivor account! Save your 256-digit Account Key below.');
      setUpgradePassword('');
      await refreshSlots();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Guest upgrade failed.');
    } finally {
      setBusy(false);
    }
  };

  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNextLevel)) * 100));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/92 p-2.5 sm:p-5 overflow-hidden">
      <div className="lsr-obsidian-glass lsr-corner-accent flex w-full max-w-6xl h-[92dvh] flex-col rounded-2xl text-slate-100 overflow-hidden">
        {/* Top Profile Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-4 sm:px-6 py-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#e5b963]/45 bg-[#e5b963]/12 text-[#f4d58d] font-display font-bold text-lg shrink-0">
              {profile.username.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                  {profile.username}
                </h2>
                <span className="font-mono text-[11px] text-[#f4d58d]">
                  {user.userId}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  · {user.isGuest ? 'Temporary Guest' : 'Permanent Account'}
                </span>
              </div>
              <div className="text-xs text-slate-400 truncate">
                {profile.designation} · Level {profile.level} · Day {profile.statistics.survivalDays}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onProceedToMenu();
              }}
              className="lsr-cta-gold inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-display font-bold cursor-pointer whitespace-nowrap"
            >
              <span>{isOnboardingGate ? 'Enter Command Menu' : 'Return to Menu'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {onClose && !isOnboardingGate && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Survivor Profile"
                className="rounded-xl p-2 bg-white/[0.04] border border-white/10 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#06090f]/75 px-4 sm:px-6 py-2.5 shrink-0">
          {TAB_ITEMS.map((item) => {
            const active = activeTab === item.id;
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#e5b963] text-[#090b10] font-bold'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Feedback Banners */}
        {(errorMsg || statusMsg) && (
          <div className="px-4 sm:px-6 pt-3 shrink-0">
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

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 flex flex-col gap-5">
                {user.isGuest && (
                  <div className="rounded-2xl border border-amber-500/45 bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-amber-300">Temporary Guest Session</div>
                      <p className="text-xs text-amber-100/80 mt-0.5">
                        Guest saves are marked temporary and isolated from permanent player accounts. Upgrade to save permanently with a 256-digit key.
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

                <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <h3 className="font-display text-sm font-bold text-white">Survivor Dossier</h3>
                    <span className="font-mono text-[11px] text-[#e5b963]">{user.userId}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">Designation / Callsign Title</label>
                      <input
                        type="text"
                        value={designationDraft}
                        onChange={(e) => setDesignationDraft(e.target.value)}
                        maxLength={48}
                        className="w-full rounded-xl border border-white/15 bg-[#04060a] px-3 py-2 text-white focus:border-[#e5b963] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Insignia Avatar</label>
                      <select
                        value={avatarDraft}
                        onChange={(e) => setAvatarDraft(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#04060a] px-3 py-2 text-white focus:border-[#e5b963] focus:outline-none"
                      >
                        {AVATAR_OPTIONS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Field Biography</label>
                    <textarea
                      rows={3}
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      maxLength={320}
                      className="w-full rounded-xl border border-white/15 bg-[#04060a] p-3 text-xs text-white focus:border-[#e5b963] focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveOverview}
                      className="lsr-cta-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Identity</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-col gap-4 tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[#e5b963]">Experience &amp; Standing</span>
                    <span className="font-display text-base font-bold text-white">Level {profile.level}</span>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1.5">
                      <span>XP Progress</span>
                      <span>{profile.xp} / {profile.xpToNextLevel} ({xpPct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-[#e5b963]" style={{ width: `${xpPct}%` }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                    <div>
                      <div className="text-slate-400">Current Location</div>
                      <div className="font-semibold text-white mt-0.5 truncate">{profile.statistics.currentLocation}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Origin Sector</div>
                      <div className="font-semibold text-white mt-0.5 truncate">{profile.originRegion}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Missions Completed</div>
                      <div className="font-display font-bold text-[#f4d58d] mt-0.5">{profile.statistics.missionsCompleted}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Policy Accepted</div>
                      <div className="font-mono text-emerald-400 mt-0.5">v{policyStatus.policyVersion}</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={onStartNewGame}
                    className="lsr-cta-gold w-full rounded-xl py-2.5 text-xs font-display font-bold cursor-pointer"
                  >
                    Launch New Expedition
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('saves')}
                    className="lsr-btn-obsidian w-full rounded-xl py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    Manage Account Save Slots ({saveSlots.length})
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. STATISTICS */}
          {activeTab === 'statistics' && (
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
                <div key={stat.label} className="rounded-xl border border-white/10 bg-[#06090f]/75 p-4">
                  <div className="text-[11px] text-slate-400">{stat.label}</div>
                  <div className="mt-1 font-display text-lg font-bold text-[#f4d58d]">{stat.value}</div>
                </div>
              ))}
            </div>
          )}

          {/* 3. SURVIVAL PROGRESSION */}
          {activeTab === 'progression' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
              <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5">
                <h3 className="font-display text-sm font-bold text-white mb-4">Core Survivor Attributes</h3>
                <div className="flex flex-col gap-3 text-xs">
                  {Object.entries(profile.survivalProgression.skills).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between border-b border-white/10 pb-2">
                      <span className="capitalize text-slate-300">{k}</span>
                      <span className="font-mono font-bold text-[#f4d58d]">Tier {v}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5">
                <h3 className="font-display text-sm font-bold text-white mb-4">Sanctuary Compound &amp; Grid Status</h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-400">Active Game Mode</div>
                    <div className="font-semibold text-white capitalize mt-0.5">{profile.survivalProgression.activeGameMode}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Difficulty Tier</div>
                    <div className="font-semibold text-white capitalize mt-0.5">{profile.survivalProgression.activeDifficulty}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Sanctuary Power Grid</div>
                    <div className="font-mono font-bold text-emerald-400 mt-0.5">{profile.survivalProgression.basePowerKw} kW</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Clean Water Reserve</div>
                    <div className="font-mono font-bold text-sky-400 mt-0.5">{profile.survivalProgression.waterReservePct}%</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Rebirth NG+ Cycles</div>
                    <div className="font-mono font-bold text-[#f4d58d] mt-0.5">{profile.survivalProgression.rebirthCount}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Aurelion Sector</div>
                    <div className="font-semibold text-white mt-0.5">{profile.survivalProgression.aurelionFloor}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 4. STORY PROGRESS */}
          {activeTab === 'story' && (
            <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3 tabular-nums">
                <div>
                  <div className="text-xs font-mono text-[#e5b963]">
                    Day {profile.storyProgress.campaignDay} · Mission #{profile.storyProgress.missionNumber}
                  </div>
                  <h3 className="font-display text-base font-bold text-white mt-0.5">
                    {profile.storyProgress.missionTitle}
                  </h3>
                </div>
                <span className="font-mono text-sm font-bold text-[#f4d58d]">
                  {profile.storyProgress.progressPercent}% Complete
                </span>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">Unlocked Sanctuary Facilities</div>
                <div className="flex flex-wrap gap-2 text-xs font-mono text-[#f4d58d]">
                  {profile.storyProgress.unlockedFacilities.map((fac) => (
                    <span key={fac} className="rounded-lg border border-white/10 bg-[#04060a] px-3 py-1">
                      {fac}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">Recorded Story Decisions</div>
                {profile.storyProgress.storyDecisions.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Major campaign decisions and ORION-9 outcomes recorded during your run will appear here.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {profile.storyProgress.storyDecisions.map((d) => (
                      <div key={d.id} className="rounded-xl border border-white/10 bg-[#04060a] px-3.5 py-2.5 text-xs flex justify-between gap-2">
                        <span className="text-white font-semibold">{d.title}: {d.choice}</span>
                        <span className="font-mono text-slate-400">Day {d.day}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. INVENTORY */}
          {activeTab === 'inventory' && (
            <div className="flex flex-col gap-4 tabular-nums">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: 'Timber & Planks', val: profile.inventorySnapshot.resourcesSummary.wood },
                  { label: 'Stone', val: profile.inventorySnapshot.resourcesSummary.stone },
                  { label: 'Metal Scrap', val: profile.inventorySnapshot.resourcesSummary.metalScrap },
                  { label: 'Clean Water', val: profile.inventorySnapshot.resourcesSummary.cleanWater },
                  { label: 'Fuel Canisters', val: profile.inventorySnapshot.resourcesSummary.fuel },
                ].map((r) => (
                  <div key={r.label} className="rounded-xl border border-white/10 bg-[#06090f]/75 p-3.5">
                    <div className="text-[11px] text-slate-400">{r.label}</div>
                    <div className="font-display text-lg font-bold text-[#f4d58d] mt-1">{r.val}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5">
                  <h3 className="font-display text-sm font-bold text-white mb-3">Equipped Gear &amp; Hotbar</h3>
                  <div className="text-xs text-slate-300 mb-3">
                    Armor: <strong className="text-white">{profile.inventorySnapshot.equippedArmor}</strong> · Mask: <strong className="text-white">{profile.inventorySnapshot.equippedMask}</strong>
                  </div>
                  <div className="flex flex-col gap-1.5 text-xs">
                    {profile.inventorySnapshot.hotbar.map((item, idx) => (
                      <div key={idx} className="flex justify-between rounded-lg border border-white/10 bg-[#04060a] px-3 py-2">
                        <span>{item.name}</span>
                        <span className="font-mono text-[#f4d58d]">x{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5">
                  <h3 className="font-display text-sm font-bold text-white mb-3">Backpack Supplies</h3>
                  <div className="flex flex-col gap-1.5 text-xs max-h-60 overflow-y-auto">
                    {profile.inventorySnapshot.backpack.map((item, idx) => (
                      <div key={idx} className="flex justify-between rounded-lg border border-white/10 bg-[#04060a] px-3 py-2">
                        <span>{item.name}</span>
                        <span className="font-mono text-slate-300">x{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. VEHICLES */}
          {activeTab === 'vehicles' && (
            <div className="flex flex-col gap-4 tabular-nums">
              <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-[#e5b963]">Railway &amp; Fleet Assignment</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {profile.vehiclesSnapshot.activeVehicle || 'On Foot · Sanctuary Compound'}
                  </div>
                </div>
                <div className="text-xs text-slate-300">
                  Active Rail Ticket: <span className="font-mono text-[#f4d58d]">{profile.vehiclesSnapshot.activeRailwayTicket || 'None'}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {profile.vehiclesSnapshot.garageVehicles.map((v) => (
                  <div key={v.id} className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-white">{v.name}</span>
                      <span className="text-[11px] font-mono text-[#e5b963]">{v.status}</span>
                    </div>
                    <div className="text-xs font-mono text-slate-400">
                      Hull Integrity: {v.integrity}% · Fuel Reserve: {v.fuel}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. ACHIEVEMENTS */}
          {activeTab === 'achievements' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
              {ACHIEVEMENTS.map((ach) => {
                const earned = profile.achievementsUnlocked.find((a) => a.id === ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-2 ${
                      earned
                        ? 'border-[#e5b963]/45 bg-[#e5b963]/10'
                        : 'border-white/10 bg-[#06090f]/75 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-white">{ach.title}</span>
                      <span className={`font-mono text-[11px] ${earned ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {earned ? 'Unlocked' : `Target ${ach.target}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{ach.description}</p>
                    <div className="text-[11px] font-mono text-[#f4d58d]">Reward: {ach.rewardLabel}</div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 8. SAVE SLOTS */}
          {activeTab === 'saves' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-400">
                  {user.isGuest
                    ? 'Temporary guest checkpoints are isolated to this guest session.'
                    : `Private cloud SQLite save slots bound exclusively to ${user.username} (${user.userId}).`}
                </div>
                <button
                  type="button"
                  onClick={onStartNewGame}
                  className="lsr-cta-gold rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  New World Save
                </button>
              </div>

              {saveSlots.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-10 text-center text-xs text-slate-400">
                  No save slots recorded for this Survivor account yet. Start a New Game or save during gameplay.
                </div>
              ) : (
                saveSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-xl border border-white/10 bg-[#06090f]/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      {renamingSlotId === slot.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            maxLength={80}
                            className="rounded-lg border border-[#e5b963] bg-[#04060a] px-2.5 py-1 text-xs text-white focus:outline-none"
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
                            className="lsr-cta-gold rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingSlotId(null)}
                            className="lsr-btn-obsidian rounded-lg px-2.5 py-1 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="font-bold text-sm text-white truncate">{slot.name}</div>
                      )}
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-1">
                        Day {slot.dayCount} · {slot.difficulty} · {slot.gameMode} · {new Date(slot.timestamp).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadSaveSlot(slot.id)}
                        className="lsr-cta-gold rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer"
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
                      className="lsr-btn-obsidian rounded-lg px-3 py-1.5 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 9. FRIENDS / COMPANIONS */}
          {activeTab === 'friends' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {profile.friends.map((f) => (
                <div key={f.id} className="rounded-xl border border-white/10 bg-[#06090f]/75 p-4 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-white">{f.name}</span>
                    <span className="font-mono text-[11px] text-[#f4d58d]">Bond {f.bondLevel}</span>
                  </div>
                  <div className="text-xs text-slate-300">{f.role}</div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {f.status} · {f.location}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 10. ACCOUNT SECURITY */}
          {activeTab === 'security' && (
            <div className="flex flex-col gap-5">
              {/* One-Time Key Reveal Banner */}
              {rotatedKeyOnce && (
                <div className="rounded-2xl border border-amber-500/50 bg-amber-950/35 p-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-display text-sm font-bold text-amber-300">
                      New 256-Digit Account Key (Shown Once)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(rotatedKeyOnce);
                        setCopiedRotatedKey(true);
                        setTimeout(() => setCopiedRotatedKey(false), 2000);
                      }}
                      className="lsr-btn-obsidian inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs cursor-pointer"
                    >
                      {copiedRotatedKey ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedRotatedKey ? 'Copied' : 'Copy 256 Digits'}</span>
                    </button>
                  </div>
                  <div className="font-mono text-[11px] leading-6 text-[#f4d58d] break-all select-all">
                    {rotatedKeyOnce.match(/.{1,16}/g)?.join(' ')}
                  </div>
                </div>
              )}

              {/* Guest Upgrade Form */}
              {user.isGuest && (
                <form
                  onSubmit={handleUpgradeGuest}
                  className="rounded-2xl border border-[#e5b963]/40 bg-[#e5b963]/8 p-5 flex flex-col gap-3"
                >
                  <h3 className="font-display text-sm font-bold text-[#f4d58d]">
                    Upgrade Guest to Permanent Survivor Account
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={32}
                      value={upgradeUsername}
                      onChange={(e) => setUpgradeUsername(e.target.value)}
                      placeholder="New permanent username"
                      className="rounded-xl border border-white/15 bg-[#04060a] px-3 py-2.5 text-white focus:border-[#e5b963] focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      value={upgradePassword}
                      onChange={(e) => setUpgradePassword(e.target.value)}
                      placeholder="Password (min 8 chars)"
                      className="rounded-xl border border-white/15 bg-[#04060a] px-3 py-2.5 text-white focus:border-[#e5b963] focus:outline-none"
                    />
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
                    <span>I confirm converting this temporary guest session into a registered account</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={busy || !upgradeConfirm}
                      className="lsr-cta-gold rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-45 cursor-pointer"
                    >
                      Upgrade &amp; Generate 256-Digit Key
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
                      className="lsr-btn-obsidian rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Burn &amp; Reset Guest Session
                    </button>
                  </div>
                </form>
              )}

              {/* Active Sessions Manager */}
              <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">Active Device Sessions</h3>
                    <div className="text-[11px] font-mono text-slate-400">
                      Session Version v{user.sessionVersion} · Server stores SHA-256 token hashes only
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await rotateActiveSession();
                        setSessions(res.activeSessions);
                        setStatusMsg('Current session token rotated.');
                      }}
                      className="lsr-btn-obsidian inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#e5b963]" />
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
                      className="rounded-xl border border-white/10 bg-[#04060a] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {s.deviceLabel} {s.isCurrent ? '(Current Session)' : ''}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {s.sessionId} · Expires {new Date(s.expiresAt).toLocaleDateString()}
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
                        className="lsr-btn-obsidian rounded-lg px-3 py-1.5 text-xs text-rose-300 cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sensitive Credential Rotation & Deletion */}
              {!user.isGuest && (
                <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-col gap-4">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-[#e5b963]" />
                      <span>Sensitive Security Actions (Reauthentication Required)</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Enter your current password or 256-digit Account Key below before rotating credentials or deleting your account.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <input
                      type="password"
                      value={reauthPassword}
                      onChange={(e) => setReauthPassword(e.target.value)}
                      placeholder="Current password for reauth"
                      className="rounded-xl border border-white/15 bg-[#04060a] px-3 py-2.5 text-white focus:border-[#e5b963] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={reauthKey}
                      onChange={(e) => setReauthKey(e.target.value)}
                      placeholder="Or current 256-digit Account Key"
                      className="rounded-xl border border-white/15 bg-[#04060a] px-3 py-2.5 font-mono text-white focus:border-[#e5b963] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                    <div className="flex flex-col gap-2">
                      <div className="text-xs font-semibold text-white">Change Account Password</div>
                      <input
                        type="password"
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder="New password (min 8 chars)"
                        className="rounded-xl border border-white/15 bg-[#04060a] px-3 py-2 text-xs text-white focus:border-[#e5b963] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy || !newPasswordInput}
                        onClick={handleChangePassword}
                        className="lsr-btn-obsidian rounded-xl py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                      >
                        Update Password &amp; Rotate Sessions
                      </button>
                    </div>

                    <div className="flex flex-col gap-2 justify-between">
                      <div>
                        <div className="text-xs font-semibold text-white">Rotate 256-Digit Account Key</div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Invalidates your previous 256-digit key immediately and displays a fresh credential once.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleRotateKey}
                        className="lsr-cta-gold rounded-xl py-2 text-xs font-bold cursor-pointer disabled:opacity-45"
                      >
                        Rotate 256-Digit Key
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
                        className="w-28 rounded-xl border border-rose-500/40 bg-[#04060a] px-3 py-2 text-xs font-mono text-rose-200 focus:outline-none"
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

              <div className="flex justify-end">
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

          {/* 11. SETTINGS */}
          {activeTab === 'settings' && (
            <div className="rounded-2xl border border-white/10 bg-[#06090f]/75 p-5 flex flex-col gap-4 text-xs">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="font-display text-sm font-bold text-white">Account-Synced Preferences</h3>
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
                  className="lsr-cta-gold rounded-xl px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Save Preferences
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Master Volume</span>
                    <span className="font-mono text-[#f4d58d]">{Math.round(profile.settings.masterVolume * 100)}%</span>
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
                    <span className="font-mono text-[#f4d58d]">{profile.settings.fieldOfView}°</span>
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
                        settings: { ...profile.settings, fieldOfView: parseInt(e.target.value, 10) },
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
