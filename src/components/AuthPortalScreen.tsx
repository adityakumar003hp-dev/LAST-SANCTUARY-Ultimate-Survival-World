import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import type { AuthSessionSnapshot, PolicyStatus } from '../types/auth';
import {
  confirmCredentialBackup,
  downloadCredentialBackupFile,
  loginWithAccountKey,
  loginWithPassword,
  logoutAllDevices,
  logoutCurrentSession,
  recoverPasswordWithKey,
  registerAccount,
  rotateGuestSession,
  safeCopyText,
  startGuestSession,
} from '../utils/authClient';
import { soundEngine } from '../utils/audio';

interface AuthPortalScreenProps {
  policyStatus: PolicyStatus;
  activeSession?: AuthSessionSnapshot | null;
  onAuthenticated: (snapshot: AuthSessionSnapshot) => void;
  onLoggedOut?: () => void;
  onOpenPrivacyPolicy: () => void;
  onClose?: () => void;
}

type AuthTab = 'login' | 'signup';
type LoginSubMode = 'password' | 'credential' | 'recover';

function format256Digits(digits: string): string {
  return digits.match(/.{1,16}/g)?.join(' ') ?? digits;
}

export const AuthPortalScreen: React.FC<AuthPortalScreenProps> = ({
  policyStatus,
  activeSession = null,
  onAuthenticated,
  onLoggedOut,
  onOpenPrivacyPolicy,
  onClose,
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [loginMode, setLoginMode] = useState<LoginSubMode>('password');

  // Login Form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Credential Login Form
  const [credIdentifier, setCredIdentifier] = useState('');
  const [accountKeyInput, setAccountKeyInput] = useState('');

  // Sign Up Form
  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  // Recovery Form
  const [recIdentifier, setRecIdentifier] = useState('');
  const [recAccountKey, setRecAccountKey] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');
  const [showRecPass, setShowRecPass] = useState(false);

  // One-Time 256-Digit Cryptographic Credential Reveal
  const [createdReveal, setCreatedReveal] = useState<{
    snapshot: AuthSessionSnapshot;
    accountKeyOnce: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [downloadedBackup, setDownloadedBackup] = useState(false);
  const [acknowledgedKey, setAcknowledgedKey] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const currentUser = activeSession?.authenticated ? activeSession.user : null;

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    soundEngine.playUIClick();
    try {
      const snap = await loginWithPassword({
        identifier: loginIdentifier.trim(),
        password: loginPassword,
      });
      soundEngine.playBuildSnap();
      onAuthenticated(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleKeyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleaned = accountKeyInput.replace(/\s+/g, '');
    if (!/^[0-9]{256}$/.test(cleaned)) {
      setErrorMsg(`Account Credential must contain exactly 256 decimal digits (currently ${cleaned.length}).`);
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    soundEngine.playUIClick();
    try {
      const snap = await loginWithAccountKey({
        identifier: credIdentifier.trim() || undefined,
        accountKey: cleaned,
      });
      soundEngine.playBuildSnap();
      onAuthenticated(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || '256-digit credential verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    soundEngine.playUIClick();
    try {
      const res = await registerAccount({
        email: regEmail.trim(),
        username: regUsername.trim(),
        password: regPassword,
        policyAccepted: policyStatus.accepted,
      });
      soundEngine.playBuildSnap();
      setCreatedReveal({
        accountKeyOnce: res.accountKeyOnce,
        snapshot: {
          authenticated: true,
          user: res.user,
          session: res.session ?? null,
          credentialHistory: res.credentialHistory,
          profile: res.profile,
          policy: policyStatus,
          cookieProtection: {
            httpOnly: true,
            secureOverHttps: window.location.protocol === 'https:',
            sameSite: window.location.protocol === 'https:' ? 'None; Partitioned' : 'Lax',
          },
        },
      });
      setRegPassword('');
      setRegConfirmPassword('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoverPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleaned = recAccountKey.replace(/\s+/g, '');
    if (!/^[0-9]{256}$/.test(cleaned)) {
      setErrorMsg(`Account Credential must contain exactly 256 decimal digits (currently ${cleaned.length}).`);
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await recoverPasswordWithKey({
        identifier: recIdentifier.trim(),
        accountKey: cleaned,
        newPassword: recNewPassword,
      });
      soundEngine.playBuildSnap();
      setInfoMsg('Password recovered and all previous sessions revoked. Signing in...');
      const snap = await loginWithPassword({
        identifier: recIdentifier.trim(),
        password: recNewPassword,
      });
      onAuthenticated(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Password recovery failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestMode = async () => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    soundEngine.playUIClick();
    try {
      const snap = await startGuestSession();
      onAuthenticated(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create temporary guest session.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRotateGuest = async () => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    soundEngine.playUIClick();
    try {
      const snap = await rotateGuestSession();
      setInfoMsg(`Rotated guest session cleanly to ${snap.user?.userId}.`);
      onAuthenticated(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not rotate guest session.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutOne = async () => {
    setSubmitting(true);
    try {
      await logoutCurrentSession();
      onLoggedOut?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not log out.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutAll = async () => {
    setSubmitting(true);
    try {
      await logoutAllDevices();
      onLoggedOut?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not log out all devices.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyAccountKey = async () => {
    if (!createdReveal) return;
    const ok = await safeCopyText(createdReveal.accountKeyOnce);
    if (ok) {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2400);
    } else {
      setErrorMsg('Clipboard access blocked. Use "Download Backup (.txt)" or select the credential text manually.');
    }
  };

  const handleDownloadBackup = () => {
    if (!createdReveal || !createdReveal.snapshot.user) return;
    downloadCredentialBackupFile({
      userId: createdReveal.snapshot.user.userId,
      username: createdReveal.snapshot.user.username,
      email: createdReveal.snapshot.user.email,
      credential256: createdReveal.accountKeyOnce,
    });
    setDownloadedBackup(true);
  };

  const handleCompleteReveal = async () => {
    if (!createdReveal || !acknowledgedKey || submitting) return;
    setSubmitting(true);
    try {
      const { confirmedAt } = await confirmCredentialBackup().catch(() => ({
        confirmedAt: new Date().toISOString(),
      }));
      const nextSnap: AuthSessionSnapshot = {
        ...createdReveal.snapshot,
        user: createdReveal.snapshot.user
          ? { ...createdReveal.snapshot.user, backupConfirmedAt: confirmedAt }
          : null,
      };
      onAuthenticated(nextSnap);
    } finally {
      setSubmitting(false);
    }
  };

  // --- ONE-TIME 256-DIGIT CRYPTOGRAPHIC CREDENTIAL REVEAL GATE ---
  if (createdReveal) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05060c] p-3 sm:p-5 overflow-y-auto">
        <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(99,102,241,0.16),transparent_48%),radial-gradient(circle_at_80%_75%,rgba(168,85,247,0.12),transparent_52%)]" />
        <div className="relative z-10 w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/12 bg-[#0a0d17]/95 backdrop-blur-xl p-5 sm:p-7 text-slate-100 shadow-[0_28px_80px_rgba(0,0,0,0.85)]">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#6366f1]/45 bg-[#6366f1]/15 text-[#a5b4fc]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-[#e5b963] truncate">
                  {createdReveal.snapshot.user?.userId} · @{createdReveal.snapshot.user?.username}
                </div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  Save Your 256-Digit Cryptographic Credential
                </h2>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-200 leading-relaxed flex items-start gap-3">
            <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              Generated exclusively on the server using Node.js CSPRNG with uniform decimal sampling (~850 bits of entropy). This is a high-entropy bearer recovery secret—not an encryption key for your data. It is displayed <strong>ONLY ONCE</strong> because only a salted scrypt hash is persisted in SQLite.
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-indigo-400/30 bg-[#05070e] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-mono text-slate-400">
                256 Decimal Digits (Credential v1)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAccountKey}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#121629] hover:border-indigo-400/60 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-[#a5b4fc]" />}
                  <span>{copiedKey ? 'Copied 256 Digits' : 'Copy Credential'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5b963]/35 bg-[#e5b963]/12 hover:bg-[#e5b963]/20 px-3 py-1.5 text-xs font-semibold text-[#f4d58d] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{downloadedBackup ? 'Backup Saved (.txt)' : 'Download Backup'}</span>
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#03050a] p-3 font-mono text-[11px] sm:text-xs leading-6 text-[#f4d58d] break-all select-all tabular-nums">
              {format256Digits(createdReveal.accountKeyOnce)}
            </div>
          </div>

          <label className="mt-4 flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acknowledgedKey}
              onChange={(e) => setAcknowledgedKey(e.target.checked)}
              className="mt-0.5 h-4 w-4 cursor-pointer accent-indigo-500"
            />
            <span>
              I confirm that I have securely copied or downloaded my 256-digit account credential and understand the server cannot recover it if lost.
            </span>
          </label>

          <button
            type="button"
            disabled={!acknowledgedKey || submitting}
            onClick={handleCompleteReveal}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6366f1] to-[#4f46e5] hover:from-[#7174ff] hover:to-[#5b52f0] py-3.5 text-sm font-display font-bold tracking-wide text-white shadow-lg shadow-indigo-950/60 disabled:opacity-40 cursor-pointer transition-all"
          >
            <span>{submitting ? 'Confirming Backup...' : 'Continue to Survivor Profile'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05060c] p-3 sm:p-5 overflow-y-auto">
      {/* Subtle PlayDuoChess-inspired multi-hue dark glass nebula ambient */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_24%_22%,rgba(99,102,241,0.16),transparent_42%),radial-gradient(circle_at_76%_74%,rgba(168,85,247,0.12),transparent_46%),radial-gradient(circle_at_50%_50%,rgba(229,185,99,0.06),transparent_65%)]"
      />

      <div className="relative z-10 w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/12 bg-[#0a0d17]/95 backdrop-blur-xl text-slate-100 shadow-[0_28px_80px_rgba(0,0,0,0.88)]">
        {/* Top Modal Header ("User Account" matching PlayDuoChess visual reference) */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-500/15 text-indigo-300">
              <UserCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                User Account
              </h1>
              <div className="text-[10px] font-mono text-slate-400 tracking-wide truncate">
                LAST SANCTUARY · CRYPTOGRAPHIC AUTH
              </div>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close User Account"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="p-5 flex flex-col gap-4">
          {/* ACTIVE IDENTITY Card (Reproduces PlayDuoChess screenshot identity & security summary) */}
          <div className="rounded-xl border border-white/10 bg-[#0e1220] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Active Identity
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm sm:text-base font-bold text-white truncate max-w-[190px]">
                    {currentUser ? currentUser.userId : 'UNAUTHENTICATED'}
                  </span>
                  {currentUser ? (
                    currentUser.isGuest ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-indigo-400/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                        <Shield className="h-2.5 w-2.5" />
                        <span>Free Instant Guest</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        Registered Account
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      Sign In Required
                    </span>
                  )}
                </div>
                {currentUser && !currentUser.isGuest && (
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                    @{currentUser.username} {currentUser.email ? `· ${currentUser.email}` : ''}
                  </div>
                )}
              </div>

              {currentUser && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {currentUser.isGuest ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleRotateGuest}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 hover:bg-indigo-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Burn &amp; Rotate Session</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleLogoutAll}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/40 hover:bg-amber-900/50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 cursor-pointer"
                      >
                        <Shield className="h-3 w-3" />
                        <span>Log Out All Devices</span>
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleLogoutOne}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/45 hover:bg-rose-900/55 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 cursor-pointer"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>Log Out</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-white/8 bg-[#070a13] p-3 text-[11px] font-mono flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Session Fingerprint:</span>
                <span className="text-slate-200 truncate">
                  {currentUser?.securityTokenMasked || 'Pending server issuance'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Cookie Protection:</span>
                <span className="text-emerald-400">HttpOnly · Secure · SameSite</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Bearer Credential:</span>
                <span className="text-[#f4d58d]">256-Digit CSPRNG (~850-bit)</span>
              </div>
            </div>

            {currentUser && activeSession && (
              <button
                type="button"
                onClick={() => onAuthenticated(activeSession)}
                className="w-full rounded-lg border border-emerald-400/35 bg-emerald-500/12 hover:bg-emerald-500/20 py-2 text-xs font-semibold text-emerald-200 cursor-pointer transition-colors"
              >
                Continue as {currentUser.username} →
              </button>
            )}
          </div>

          {/* LOG IN / SIGN UP Tabs */}
          <div className="grid grid-cols-2 border-b border-white/10 text-xs font-bold tracking-wider uppercase">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === 'login'
                  ? 'border-[#6366f1] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Log In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === 'signup'
                  ? 'border-[#6366f1] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Sign Up</span>
            </button>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200">
              {infoMsg}
            </div>
          )}

          {/* TAB 1: LOG IN */}
          {tab === 'login' && (
            <div className="flex flex-col gap-3">
              {/* Sub-mode switcher: Password | 256-Digit Credential | Recover Password */}
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#060811] p-1 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('password');
                    setErrorMsg(null);
                  }}
                  className={`rounded-lg py-1.5 px-1 transition-colors cursor-pointer whitespace-nowrap ${
                    loginMode === 'password'
                      ? 'bg-[#6366f1] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('credential');
                    setErrorMsg(null);
                  }}
                  className={`rounded-lg py-1.5 px-1 transition-colors cursor-pointer whitespace-nowrap ${
                    loginMode === 'credential'
                      ? 'bg-[#6366f1] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  256-Digit Key
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('recover');
                    setErrorMsg(null);
                  }}
                  className={`rounded-lg py-1.5 px-1 transition-colors cursor-pointer whitespace-nowrap ${
                    loginMode === 'recover'
                      ? 'bg-[#6366f1] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Recover
                </button>
              </div>

              {loginMode === 'password' && (
                <form onSubmit={handlePasswordLogin} className="flex flex-col gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Email or Username
                    </label>
                    <input
                      type="text"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="Enter email or username"
                      autoComplete="username"
                      className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showLoginPass ? 'text' : 'password'}
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 pr-10 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        aria-label="Toggle password visibility"
                      >
                        {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-1 w-full rounded-xl bg-gradient-to-r from-[#6366f1] to-[#4f46e5] hover:from-[#7174ff] hover:to-[#5b52f0] py-3 text-xs sm:text-sm font-bold text-white shadow-lg shadow-indigo-950/60 disabled:opacity-50 cursor-pointer transition-all"
                  >
                    {submitting ? 'Authenticating...' : 'Log In to Account'}
                  </button>
                </form>
              )}

              {loginMode === 'credential' && (
                <form onSubmit={handleKeyLogin} className="flex flex-col gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Username or Email (Account Match Verification)
                    </label>
                    <input
                      type="text"
                      value={credIdentifier}
                      onChange={(e) => setCredIdentifier(e.target.value)}
                      placeholder="Optional email or username verification"
                      className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label className="font-semibold text-slate-300">
                        256-Digit Account Credential
                      </label>
                      <span className="font-mono text-[11px] text-[#f4d58d] tabular-nums">
                        {accountKeyInput.replace(/\s+/g, '').length}/256
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      required
                      value={accountKeyInput}
                      onChange={(e) => setAccountKeyInput(e.target.value)}
                      placeholder="Paste your 256-digit cryptographic account credential..."
                      className="w-full rounded-xl border border-white/12 bg-[#070a13] p-3 text-xs font-mono text-[#f4d58d] focus:border-[#6366f1] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-gradient-to-r from-[#6366f1] to-[#4f46e5] hover:from-[#7174ff] hover:to-[#5b52f0] py-3 text-xs sm:text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Verifying Credential...' : 'Authenticate With 256-Digit Credential'}
                  </button>
                </form>
              )}

              {loginMode === 'recover' && (
                <form onSubmit={handleRecoverPassword} className="flex flex-col gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Email or Username
                    </label>
                    <input
                      type="text"
                      required
                      value={recIdentifier}
                      onChange={(e) => setRecIdentifier(e.target.value)}
                      placeholder="Your registered email or username"
                      className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label className="font-semibold text-slate-300">256-Digit Account Credential</label>
                      <span className="font-mono text-[11px] text-[#f4d58d] tabular-nums">
                        {recAccountKey.replace(/\s+/g, '').length}/256
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      required
                      value={recAccountKey}
                      onChange={(e) => setRecAccountKey(e.target.value)}
                      placeholder="Paste your 256-digit credential..."
                      className="w-full rounded-xl border border-white/12 bg-[#070a13] p-3 text-xs font-mono text-[#f4d58d] focus:border-[#6366f1] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      New Password (min 8 chars)
                    </label>
                    <div className="relative">
                      <input
                        type={showRecPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={recNewPassword}
                        onChange={(e) => setRecNewPassword(e.target.value)}
                        placeholder="Create new strong password"
                        className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 pr-10 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRecPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {showRecPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-gradient-to-r from-[#6366f1] to-[#4f46e5] hover:from-[#7174ff] hover:to-[#5b52f0] py-3 text-xs sm:text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Resetting Password...' : 'Reset Password & Revoke Prior Sessions'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB 2: SIGN UP */}
          {tab === 'signup' && (
            <form onSubmit={handleSignup} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    maxLength={160}
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="survivor@sanctuary.world"
                    autoComplete="email"
                    className="w-full rounded-xl border border-white/12 bg-[#070a13] pl-9 pr-3.5 py-2.5 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="e.g. Xaniz_Survivor"
                  autoComplete="username"
                  className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Password (min 8 characters)
                </label>
                <div className="relative">
                  <input
                    type={showRegPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a strong password"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 pr-10 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showRegPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Confirm Password
                </label>
                <input
                  type={showRegPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-white/12 bg-[#070a13] px-3.5 py-2.5 text-sm text-white focus:border-[#6366f1] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full rounded-xl bg-gradient-to-r from-[#6366f1] to-[#4f46e5] hover:from-[#7174ff] hover:to-[#5b52f0] py-3 text-xs sm:text-sm font-bold text-white shadow-lg shadow-indigo-950/60 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Generating 256-Digit Credential...' : 'Create Permanent Account'}
              </button>
            </form>
          )}

          {/* Guest Mode Gold Action Button (PlayDuoChess amber button) */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleGuestMode}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/45 bg-gradient-to-r from-[#2c210b] to-[#1e1709] hover:border-amber-400/75 py-2.5 px-3 text-xs font-bold text-[#f4d58d] cursor-pointer transition-colors"
          >
            <Zap className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>Continue as Guest (Instant Access)</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>

          {/* Footer Policy Agreement Link */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3 text-slate-400" />
              <span>By continuing, you agree to our</span>
            </span>
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="font-semibold text-[#f4d58d] hover:underline cursor-pointer"
            >
              Privacy Policy &amp; Terms (v{policyStatus.policyVersion})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
