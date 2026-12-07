import React, { useEffect, useState } from 'react';
import {
  X,
  Lock,
  Unlock,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Check,
  Edit3,
  Save,
  AlertTriangle,
  ShieldAlert,
  Globe,
} from 'lucide-react';
import {
  createEmptyVaultTemplate,
  fetchOwnerSecurityStatus,
  loginOwnerSecurityVault,
  logoutOwnerSecurityVault,
  setupOwnerSecurityVault,
  updateOwnerSecurityRecords,
  type OwnerVaultPayload,
  type SecuritySource,
} from '../utils/ownerVaultClient';
import { soundEngine } from '../utils/audio';

interface OwnerVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OwnerVaultModal: React.FC<OwnerVaultModalProps> = ({ isOpen, onClose }) => {
  const [statusLoading, setStatusLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [securitySource, setSecuritySource] = useState<SecuritySource>('unclaimed');

  // Server-verified Bearer session token held strictly in React memory (never persisted to browser storage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);

  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  const [unlockedPayload, setUnlockedPayload] = useState<OwnerVaultPayload | null>(null);
  const [draftPayload, setDraftPayload] = useState<OwnerVaultPayload>(createEmptyVaultTemplate);
  const [isEditing, setIsEditing] = useState(false);
  const [newVaultPassword, setNewVaultPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [revealedFields, setRevealedFields] = useState<Record<string, boolean>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      // Wipe token, decrypted records, and temporary password inputs whenever modal closes
      const activeToken = sessionToken;
      if (activeToken) {
        void logoutOwnerSecurityVault(activeToken);
      }
      setSessionToken(null);
      setLoginPassword('');
      setSetupPassword('');
      setSetupConfirmPassword('');
      setNewVaultPassword('');
      setUnlockedPayload(null);
      setDraftPayload(createEmptyVaultTemplate());
      setRevealedFields({});
      setIsEditing(false);
      setErrorMsg(null);
      setStatusMsg(null);
      return;
    }

    let cancelled = false;
    const loadStatus = async () => {
      setStatusLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchOwnerSecurityStatus();
        if (cancelled) return;
        setConfigured(res.configured);
        setSecuritySource(res.source);
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to reach security verification service.'
        );
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    };

    void loadStatus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDirectLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginPassword || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await loginOwnerSecurityVault(loginPassword);
      soundEngine.playBuildSnap();
      setSessionToken(res.token);
      setSecuritySource(res.source);
      setConfigured(true);
      setUnlockedPayload(res.records);
      setDraftPayload(res.records);
      setLoginPassword('');
      setRevealedFields({});
      if (res.needsRecoveryNotice) {
        setStatusMsg(
          'Signed in using environment security passcode. Save your updated records below to re-seal the vault under this passcode.'
        );
        setIsEditing(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Security verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFirstTimeSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setStatusMsg(null);
    if (setupPassword.length < 6) {
      setErrorMsg('Security password must be at least 6 characters.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await setupOwnerSecurityVault(setupPassword, draftPayload);
      soundEngine.playBuildSnap();
      setSessionToken(res.token);
      setSecuritySource(res.source);
      setConfigured(true);
      setUnlockedPayload(res.records);
      setDraftPayload(res.records);
      setSetupPassword('');
      setSetupConfirmPassword('');
      setStatusMsg('Security password verified & encrypted owner portal saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize security portal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || submitting) return;
    setErrorMsg(null);
    setStatusMsg(null);
    if (newVaultPassword.trim().length > 0 && newVaultPassword.trim().length < 6) {
      setErrorMsg('New security password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await updateOwnerSecurityRecords(sessionToken, draftPayload, newVaultPassword);
      soundEngine.playBuildSnap();
      setUnlockedPayload(res.records);
      setDraftPayload(res.records);
      setSecuritySource(res.source);
      setNewVaultPassword('');
      setIsEditing(false);
      setStatusMsg('Encrypted records updated securely.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update encrypted records.';
      setErrorMsg(msg);
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('invalid')) {
        setSessionToken(null);
        setUnlockedPayload(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLockAndSignOut = async () => {
    soundEngine.playUIClick();
    const token = sessionToken;
    setSessionToken(null);
    setUnlockedPayload(null);
    setDraftPayload(createEmptyVaultTemplate());
    setLoginPassword('');
    setNewVaultPassword('');
    setRevealedFields({});
    setIsEditing(false);
    setStatusMsg(null);
    setErrorMsg(null);
    if (token) {
      await logoutOwnerSecurityVault(token);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      soundEngine.playUIClick();
      window.setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Clipboard blocked inside restricted iframe
    }
  };

  const toggleReveal = (key: string) => {
    soundEngine.playUIClick();
    setRevealedFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderSecretRow = (fieldKey: string, label: string, value: string, isSecret = true) => {
    const isShown = !isSecret || Boolean(revealedFields[fieldKey]);
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-900/70 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
            {label}
          </div>
          <div className="mt-0.5 truncate font-mono text-xs text-neutral-100">
            {value ? (isShown ? value : '••••••••••••') : <span className="text-neutral-600 italic">Not set</span>}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isSecret && value && (
            <button
              type="button"
              onClick={() => toggleReveal(fieldKey)}
              className="rounded p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-amber-400 cursor-pointer"
              title={isShown ? 'Hide' : 'Reveal'}
            >
              {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={() => handleCopy(fieldKey, value)}
              className="rounded p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-emerald-400 cursor-pointer"
              title="Copy value"
            >
              {copiedField === fieldKey ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderEditorFields = () => (
    <div className="flex flex-col gap-3">
      {/* Project Overview */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3 flex flex-col gap-2.5">
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400">
          Project Overview
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Website / Project</label>
            <input
              type="text"
              value={draftPayload.projectName}
              onChange={(e) => setDraftPayload((p) => ({ ...p, projectName: e.target.value }))}
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Owner</label>
            <input
              type="text"
              value={draftPayload.ownerDisplay}
              onChange={(e) => setDraftPayload((p) => ({ ...p, ownerDisplay: e.target.value }))}
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Program Track</label>
            <input
              type="text"
              value={draftPayload.studentTrack}
              onChange={(e) => setDraftPayload((p) => ({ ...p, studentTrack: e.target.value }))}
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Hub Category</label>
            <input
              type="text"
              value={draftPayload.hubCategory}
              onChange={(e) => setDraftPayload((p) => ({ ...p, hubCategory: e.target.value }))}
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Owner Credential */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3 flex flex-col gap-2">
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-400">
          Owner Credential
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Username</label>
            <input
              type="text"
              value={draftPayload.ownerCredential.username}
              onChange={(e) =>
                setDraftPayload((p) => ({
                  ...p,
                  ownerCredential: { ...p.ownerCredential, username: e.target.value },
                }))
              }
              placeholder="Owner username"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs font-mono text-neutral-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Email</label>
            <input
              type="email"
              value={draftPayload.ownerCredential.email}
              onChange={(e) =>
                setDraftPayload((p) => ({
                  ...p,
                  ownerCredential: { ...p.ownerCredential, email: e.target.value },
                }))
              }
              placeholder="Owner email"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs font-mono text-neutral-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Password</label>
            <input
              type="password"
              value={draftPayload.ownerCredential.password}
              onChange={(e) =>
                setDraftPayload((p) => ({
                  ...p,
                  ownerCredential: { ...p.ownerCredential, password: e.target.value },
                }))
              }
              placeholder="Owner password"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs font-mono text-neutral-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Admin Panel Authentication */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3 flex flex-col gap-2">
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400">
          Admin Panel Authentication
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Admin Password</label>
            <input
              type="password"
              value={draftPayload.adminPanelAuth.password}
              onChange={(e) =>
                setDraftPayload((p) => ({
                  ...p,
                  adminPanelAuth: { ...p.adminPanelAuth, password: e.target.value },
                }))
              }
              placeholder="Admin password"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs font-mono text-neutral-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Secret Code</label>
            <input
              type="password"
              value={draftPayload.adminPanelAuth.secretCode}
              onChange={(e) =>
                setDraftPayload((p) => ({
                  ...p,
                  adminPanelAuth: { ...p.adminPanelAuth, secretCode: e.target.value },
                }))
              }
              placeholder="Secret code"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs font-mono text-neutral-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Emergency Lockdown Termination */}
      <div className="rounded-xl border border-rose-900/40 bg-rose-950/15 p-3 flex flex-col gap-2">
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-rose-400">
          Emergency Lockdown Termination
        </div>
        <div>
          <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">Owner Key</label>
          <input
            type="password"
            value={draftPayload.emergencyLockdown.ownerKey}
            onChange={(e) =>
              setDraftPayload((p) => ({
                ...p,
                emergencyLockdown: { ownerKey: e.target.value },
              }))
            }
            placeholder="Emergency termination owner key"
            className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs font-mono text-neutral-100 focus:border-rose-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Notes */}
      <div>
        <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">
          Encrypted Project Notes (Optional)
        </label>
        <textarea
          rows={2}
          value={draftPayload.extraNotes}
          onChange={(e) => setDraftPayload((p) => ({ ...p, extraNotes: e.target.value }))}
          placeholder="Additional Playduochess / Multi-Gaming-Hub notes..."
          className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100 focus:border-amber-500 focus:outline-none"
        />
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/82 backdrop-blur-md p-3 sm:p-4">
      <div className="flex w-full max-w-xl max-h-[90dvh] flex-col rounded-2xl lsr-obsidian-glass lsr-corner-accent text-[#f5f3ef] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.02] px-4 sm:px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-3 w-4 overflow-hidden rounded-[2px] border border-white/25 shrink-0 flex-col">
              <span className="h-1/3 w-full bg-[#FF9933]" />
              <span className="h-1/3 w-full bg-white" />
              <span className="h-1/3 w-full bg-[#138808]" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-display font-extrabold tracking-[0.14em] text-[#e6be70]">
                OWNER-ADITYA · MADE IN INDIA
              </h3>
              <p className="text-[11px] text-[#949ba8]">
                The Playduochess Website · Multi-Gaming-Hub · Security Portal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onClose();
            }}
            className="rounded-xl p-1.5 bg-white/[0.04] border border-white/10 hover:border-[#d4a353]/50 text-[#949ba8] hover:text-[#f5f3ef] cursor-pointer"
            aria-label="Close Owner Portal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
          {/* Public Project Identity Header */}
          <div className="rounded-xl border border-[#d4a353]/30 bg-[#d4a353]/8 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#e6be70] shrink-0" />
              <div>
                <div className="font-display font-bold text-[#f5f3ef]">The Playduochess Website · Multi-Gaming-Hub</div>
                <div className="text-[11px] text-[#949ba8]">Owner: Aditya · Class 11 Student Project</div>
              </div>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
              Scrypt · AES-256-GCM
            </span>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/45 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          {statusLoading ? (
            <div className="py-10 text-center text-xs font-mono text-[#949ba8]">
              Checking security gate status...
            </div>
          ) : !unlockedPayload ? (
            configured === false ? (
              /* First-Run Security Password Setup (One-time claim) */
              <form onSubmit={handleFirstTimeSetup} className="flex flex-col gap-3">
                <div className="rounded-xl border border-[#d4a353]/35 bg-[#d4a353]/10 p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-display font-bold text-[#f5d896]">
                      <ShieldCheck className="h-4 w-4 text-[#e6be70] shrink-0" />
                      <span>First-Run Security Setup — Claim Owner Portal</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#949ba8] leading-relaxed">
                    Create your Owner Security Password to lock and protect your Playduochess &amp; Multi-Gaming-Hub records.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-mono uppercase text-[#e6be70] block mb-1">
                        Security Password
                      </label>
                      <div className="relative">
                        <input
                          type={showSetupPassword ? 'text' : 'password'}
                          value={setupPassword}
                          onChange={(e) => setSetupPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          required
                          autoFocus
                          className="w-full rounded-lg border border-white/15 bg-white/[0.04] pl-2.5 pr-8 py-1.5 text-xs font-mono text-[#f5f3ef] focus:border-[#e6be70] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSetupPassword((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#949ba8] hover:text-[#f5f3ef] cursor-pointer"
                        >
                          {showSetupPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-mono uppercase text-[#e6be70] block mb-1">
                        Confirm Password
                      </label>
                      <input
                        type={showSetupPassword ? 'text' : 'password'}
                        value={setupConfirmPassword}
                        onChange={(e) => setSetupConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        required
                        className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-mono text-[#f5f3ef] focus:border-[#e6be70] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {renderEditorFields()}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl lsr-cta-gold py-2.5 text-xs font-display font-bold uppercase tracking-wider text-neutral-950 cursor-pointer disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{submitting ? 'Securing Portal...' : 'Set Security Password & Save Portal'}</span>
                </button>
              </form>
            ) : (
              /* Direct Playduochess-style Owner Security Password Gate */
              <form
                onSubmit={handleDirectLogin}
                className="flex flex-col gap-3.5 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:p-5"
              >
                <div className="flex flex-col items-center text-center gap-1.5 pb-1">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#d4a353]/45 bg-[#d4a353]/12 text-[#e6be70]">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div className="text-sm font-display font-bold text-[#f5f3ef]">
                    Owner Security Sign-In
                  </div>
                  <p className="text-[11px] text-[#949ba8] max-w-sm">
                    Enter your Owner Security Password to verify access and decrypt Playduochess &amp; Multi-Gaming-Hub records.
                  </p>
                </div>

                <div className="relative">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter security password"
                    autoFocus
                    className="w-full rounded-xl border border-white/15 bg-white/[0.04] pl-3.5 pr-10 py-2.5 text-sm font-mono text-[#f5f3ef] focus:border-[#e6be70] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#949ba8] hover:text-[#f5f3ef] cursor-pointer"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !loginPassword}
                  className="inline-flex items-center justify-center gap-2 rounded-xl lsr-cta-gold py-2.5 text-xs font-display font-bold uppercase tracking-wider text-neutral-950 cursor-pointer disabled:opacity-50"
                >
                  <Unlock className="h-4 w-4" />
                  <span>{submitting ? 'Verifying...' : 'Verify & Unlock Owner Portal'}</span>
                </button>
              </form>
            )
          ) : isEditing ? (
            /* Authenticated Edit & Re-Encrypt Mode */
            <form onSubmit={handleSaveEdits} className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-300">Edit Encrypted Owner Portal</span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftPayload(unlockedPayload);
                    setNewVaultPassword('');
                    setIsEditing(false);
                  }}
                  className="text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {renderEditorFields()}

              {securitySource !== 'env' && (
                <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3">
                  <label className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">
                    Change Security Password (Optional — leave blank to keep current password)
                  </label>
                  <input
                    type="password"
                    value={newVaultPassword}
                    onChange={(e) => setNewVaultPassword(e.target.value)}
                    placeholder="Optional new security password"
                    className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-xs font-mono text-neutral-100 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs font-bold uppercase tracking-wider text-neutral-950 cursor-pointer disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{submitting ? 'Encrypting & Saving...' : 'Re-Encrypt & Save Changes'}</span>
              </button>
            </form>
          ) : (
            /* Unlocked Owner Portal View */
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                  <Unlock className="h-4 w-4" />
                  <span>Owner Portal Verified</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      setDraftPayload(unlockedPayload);
                      setIsEditing(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-neutral-200 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-amber-400" />
                    <span>Edit Records</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLockAndSignOut()}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-neutral-200 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5 text-rose-400" />
                    <span>Lock</span>
                  </button>
                </div>
              </div>

              {/* Project Overview */}
              <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-3 flex flex-col gap-1.5 text-xs">
                <div className="font-bold text-amber-300 text-sm">{unlockedPayload.projectName}</div>
                <div className="text-neutral-300">Owner — {unlockedPayload.ownerDisplay}</div>
                <div className="border-t border-neutral-800 my-1" />
                <div className="text-neutral-300">{unlockedPayload.studentTrack}</div>
                <div className="font-mono text-amber-400/90 text-[11px]">{unlockedPayload.hubCategory}</div>
              </div>

              {/* Owner Credential */}
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-400">
                  Owner Credential
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {renderSecretRow('owner_user', 'Username', unlockedPayload.ownerCredential.username, false)}
                  {renderSecretRow('owner_email', 'Email', unlockedPayload.ownerCredential.email, false)}
                  {renderSecretRow('owner_pass', 'Password', unlockedPayload.ownerCredential.password, true)}
                </div>
              </div>

              {/* Admin Panel Authentication */}
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                  Admin Panel Authentication
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {renderSecretRow('admin_pass', 'Password', unlockedPayload.adminPanelAuth.password, true)}
                  {renderSecretRow('admin_code', 'Secret Code', unlockedPayload.adminPanelAuth.secretCode, true)}
                </div>
              </div>

              {/* Emergency Lockdown Termination */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Emergency Lockdown Termination</span>
                </div>
                {renderSecretRow('lockdown_key', 'Owner Key', unlockedPayload.emergencyLockdown.ownerKey, true)}
              </div>

              {unlockedPayload.extraNotes && (
                <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 mb-1">
                    Additional Notes
                  </div>
                  <p className="text-xs text-neutral-200 whitespace-pre-wrap">{unlockedPayload.extraNotes}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
