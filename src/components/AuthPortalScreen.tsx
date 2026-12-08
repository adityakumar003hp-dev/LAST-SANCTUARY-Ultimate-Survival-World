import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserPlus,
  Zap,
} from 'lucide-react';
import type { AuthSessionSnapshot, PolicyStatus } from '../types/auth';
import {
  loginWithAccountKey,
  loginWithPassword,
  recoverPasswordWithKey,
  registerAccount,
  startGuestSession,
} from '../utils/authClient';
import { soundEngine } from '../utils/audio';

interface AuthPortalScreenProps {
  policyStatus: PolicyStatus;
  onAuthenticated: (snapshot: AuthSessionSnapshot) => void;
  onOpenPrivacyPolicy: () => void;
}

type AuthTab = 'login' | 'signup' | 'recover';
type LoginMethod = 'password' | 'key';

function format256Digits(digits: string): string {
  return digits.match(/.{1,16}/g)?.join(' ') ?? digits;
}

export const AuthPortalScreen: React.FC<AuthPortalScreenProps> = ({
  policyStatus,
  onAuthenticated,
  onOpenPrivacyPolicy,
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');

  // Login Form
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [accountKeyInput, setAccountKeyInput] = useState('');

  // Sign Up Form
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  // Recovery Form
  const [recUsername, setRecUsername] = useState('');
  const [recAccountKey, setRecAccountKey] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');

  // One-time 256-digit account key reveal after registration
  const [createdReveal, setCreatedReveal] = useState<{
    snapshot: AuthSessionSnapshot;
    accountKeyOnce: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [acknowledgedKey, setAcknowledgedKey] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    soundEngine.playUIClick();
    try {
      const snap = await loginWithPassword({ username: loginUsername.trim(), password: loginPassword });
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
      setErrorMsg(`Account Key must contain exactly 256 decimal digits (currently ${cleaned.length}).`);
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    soundEngine.playUIClick();
    try {
      const snap = await loginWithAccountKey(cleaned);
      soundEngine.playBuildSnap();
      onAuthenticated(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Account Key verification failed.');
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
          session: res.session ? { ...res.session, deviceLabel: 'Current Browser' } : null,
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
      setErrorMsg(`Account Key must contain exactly 256 decimal digits (currently ${cleaned.length}).`);
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await recoverPasswordWithKey({
        username: recUsername.trim(),
        accountKey: cleaned,
        newPassword: recNewPassword,
      });
      soundEngine.playBuildSnap();
      setInfoMsg('Password recovered and prior device sessions revoked. Entering account...');
      const snap = await loginWithPassword({ username: recUsername.trim(), password: recNewPassword });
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
      setErrorMsg(err?.message || 'Could not start guest session.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyAccountKey = async () => {
    if (!createdReveal) return;
    try {
      await navigator.clipboard.writeText(createdReveal.accountKeyOnce);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2200);
    } catch {}
  };

  // One-Time 256-Digit Cryptographic Account Key Reveal Gate
  if (createdReveal) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a] p-3 sm:p-6 overflow-y-auto">
        <div className="lsr-obsidian-glass lsr-corner-accent w-full max-w-2xl rounded-2xl p-5 sm:p-7 text-slate-100">
          <div className="flex items-center gap-3 border-b border-white/10 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5b963]/45 bg-[#e5b963]/12 text-[#f4d58d]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#e5b963]">
                Immutable Survivor ID: {createdReveal.snapshot.user?.userId}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                Save Your 256-Digit Account Key
              </h2>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-200 leading-relaxed flex items-start gap-3">
            <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              This <strong>256-digit cryptographic account key</strong> is a high-entropy bearer credential generated via Node.js CSPRNG. It is shown <strong>ONLY ONCE</strong> right now. We store only a salted cryptographic hash and cannot retrieve it later. You can use it for key login, password recovery, or credential rotation.
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-[#e5b963]/35 bg-[#05080f] p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] font-mono text-slate-400">
                256 Decimal Digits (Bearer Credential)
              </span>
              <button
                type="button"
                onClick={handleCopyAccountKey}
                className="lsr-btn-obsidian inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-[#e5b963]" />}
                <span>{copiedKey ? 'Copied 256 Digits' : 'Copy Key'}</span>
              </button>
            </div>
            <div className="font-mono text-[11px] sm:text-xs leading-6 text-[#f4d58d] break-all select-all tabular-nums">
              {format256Digits(createdReveal.accountKeyOnce)}
            </div>
          </div>

          <label className="mt-4 flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acknowledgedKey}
              onChange={(e) => setAcknowledgedKey(e.target.checked)}
              className="mt-0.5 h-4 w-4 cursor-pointer"
            />
            <span>
              I have copied and stored my 256-digit Account Key safely and understand it will not be shown again unless I rotate it.
            </span>
          </label>

          <button
            type="button"
            disabled={!acknowledgedKey}
            onClick={() => onAuthenticated(createdReveal.snapshot)}
            className="lsr-cta-gold mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-display font-bold tracking-wide disabled:opacity-40 cursor-pointer"
          >
            <span>Continue to Survivor Profile</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a] p-3 sm:p-6 overflow-y-auto">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(229,185,99,0.12),transparent_55%)]" />

      <div className="lsr-obsidian-glass lsr-corner-accent relative z-10 w-full max-w-lg rounded-2xl p-5 sm:p-6 text-slate-100">
        {/* Header matching PlayDuoChess / Void Rider User Account clarity in Obsidian & Gold */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e5b963]/40 bg-[#e5b963]/12 text-[#f4d58d]">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-display text-base sm:text-lg font-bold text-white">
                Survivor Account
              </h1>
              <div className="text-[11px] font-mono text-slate-400">
                LAST SANCTUARY: REBIRTH
              </div>
            </div>
          </div>
          <span className="text-[11px] font-mono text-[#e5b963]">SQLite + Scrypt</span>
        </div>

        {/* Security Specs Block */}
        <div className="mt-4 rounded-xl border border-white/10 bg-[#06090f]/80 p-3.5 text-[11px] font-mono flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Session Storage</span>
            <span className="text-emerald-400">HttpOnly Cookie · SHA-256 Token Hash</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Account Key Standard</span>
            <span className="text-[#f4d58d]">256-Digit CSPRNG Bearer Credential</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Client Storage Policy</span>
            <span className="text-slate-300">Zero Keys/Tokens in localStorage</span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 grid grid-cols-3 border-b border-white/10 text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setTab('login'); setErrorMsg(null); setInfoMsg(null); }}
            className={`py-2.5 border-b-2 transition-colors cursor-pointer ${
              tab === 'login'
                ? 'border-[#e5b963] text-[#f4d58d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => { setTab('signup'); setErrorMsg(null); setInfoMsg(null); }}
            className={`py-2.5 border-b-2 transition-colors cursor-pointer ${
              tab === 'signup'
                ? 'border-[#e5b963] text-[#f4d58d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Sign Up
          </button>
          <button
            type="button"
            onClick={() => { setTab('recover'); setErrorMsg(null); setInfoMsg(null); }}
            className={`py-2.5 border-b-2 transition-colors cursor-pointer ${
              tab === 'recover'
                ? 'border-[#e5b963] text-[#f4d58d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Recover
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="mt-3.5 rounded-xl border border-emerald-500/45 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200">
            {infoMsg}
          </div>
        )}

        {/* TAB 1: LOG IN */}
        {tab === 'login' && (
          <div className="mt-4 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#06090f]/80 p-1 text-xs">
              <button
                type="button"
                onClick={() => { setLoginMethod('password'); setErrorMsg(null); }}
                className={`rounded-lg py-2 font-semibold transition-colors cursor-pointer ${
                  loginMethod === 'password'
                    ? 'bg-[#e5b963] text-[#090b10] font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Username &amp; Password
              </button>
              <button
                type="button"
                onClick={() => { setLoginMethod('key'); setErrorMsg(null); }}
                className={`rounded-lg py-2 font-semibold transition-colors cursor-pointer ${
                  loginMethod === 'key'
                    ? 'bg-[#e5b963] text-[#090b10] font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                256-Digit Key Login
              </button>
            </div>

            {loginMethod === 'password' ? (
              <form onSubmit={handlePasswordLogin} className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="Enter your Survivor callsign"
                    autoComplete="username"
                    className="w-full rounded-xl border border-white/15 bg-[#06090f] px-3.5 py-2.5 text-sm text-white focus:border-[#e5b963] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-white/15 bg-[#06090f] px-3.5 py-2.5 pr-10 text-sm text-white focus:border-[#e5b963] focus:outline-none"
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
                  className="lsr-cta-gold mt-1 w-full rounded-xl py-3 text-xs sm:text-sm font-display font-bold tracking-wide disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Authenticating...' : 'Log In to Sanctuary Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleKeyLogin} className="flex flex-col gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label className="font-semibold text-slate-300">256-Digit Cryptographic Account Key</label>
                    <span className="font-mono text-[11px] text-[#f4d58d] tabular-nums">
                      {accountKeyInput.replace(/\s+/g, '').length}/256
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={accountKeyInput}
                    onChange={(e) => setAccountKeyInput(e.target.value)}
                    placeholder="Paste your 256-digit Account Key..."
                    className="w-full rounded-xl border border-white/15 bg-[#06090f] p-3 text-xs font-mono text-[#f4d58d] focus:border-[#e5b963] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="lsr-cta-gold w-full rounded-xl py-3 text-xs sm:text-sm font-display font-bold tracking-wide disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Verifying 256-Digit Key...' : 'Authenticate With 256-Digit Key'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* TAB 2: SIGN UP */}
        {tab === 'signup' && (
          <form onSubmit={handleSignup} className="mt-4 flex flex-col gap-3">
            <div className="rounded-xl border border-[#e5b963]/25 bg-[#e5b963]/8 p-3 text-xs text-slate-200 leading-relaxed flex items-start gap-2.5">
              <UserPlus className="h-4 w-4 text-[#e5b963] shrink-0 mt-0.5" />
              <span>
                Creating a Survivor account issues an immutable Survivor ID and a unique 256-digit cryptographic Account Key for independent save slots, profile progression, and cross-session continuity.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Username</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                placeholder="e.g. Vanguard_01"
                autoComplete="username"
                className="w-full rounded-xl border border-white/15 bg-[#06090f] px-3.5 py-2.5 text-sm text-white focus:border-[#e5b963] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Password (min 8 characters)</label>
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
                  className="w-full rounded-xl border border-white/15 bg-[#06090f] px-3.5 py-2.5 pr-10 text-sm text-white focus:border-[#e5b963] focus:outline-none"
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
              <label className="block text-xs font-semibold text-slate-300 mb-1">Confirm Password</label>
              <input
                type={showRegPass ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                value={regConfirmPassword}
                onChange={(e) => setRegConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                autoComplete="new-password"
                className="w-full rounded-xl border border-white/15 bg-[#06090f] px-3.5 py-2.5 text-sm text-white focus:border-[#e5b963] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="lsr-cta-gold mt-1 w-full rounded-xl py-3 text-xs sm:text-sm font-display font-bold tracking-wide disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Provisioning Survivor Account...' : 'Create Permanent Survivor Account'}
            </button>
          </form>
        )}

        {/* TAB 3: PASSWORD RECOVERY */}
        {tab === 'recover' && (
          <form onSubmit={handleRecoverPassword} className="mt-4 flex flex-col gap-3">
            <div className="rounded-xl border border-white/10 bg-[#06090f]/75 p-3 text-xs text-slate-300 flex items-start gap-2.5">
              <RefreshCw className="h-4 w-4 text-[#e5b963] shrink-0 mt-0.5" />
              <span>
                Verify your username and 256-digit Account Key to set a new password and revoke all prior sessions across devices.
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Username</label>
              <input
                type="text"
                required
                value={recUsername}
                onChange={(e) => setRecUsername(e.target.value)}
                placeholder="Your registered username"
                className="w-full rounded-xl border border-white/15 bg-[#06090f] px-3.5 py-2.5 text-sm text-white focus:border-[#e5b963] focus:outline-none"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label className="font-semibold text-slate-300">256-Digit Account Key</label>
                <span className="font-mono text-[11px] text-[#f4d58d] tabular-nums">
                  {recAccountKey.replace(/\s+/g, '').length}/256
                </span>
              </div>
              <textarea
                rows={3}
                required
                value={recAccountKey}
                onChange={(e) => setRecAccountKey(e.target.value)}
                placeholder="Paste your 256-digit Account Key..."
                className="w-full rounded-xl border border-white/15 bg-[#06090f] p-3 text-xs font-mono text-[#f4d58d] focus:border-[#e5b963] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={recNewPassword}
                onChange={(e) => setRecNewPassword(e.target.value)}
                placeholder="New strong password"
                className="w-full rounded-xl border border-white/15 bg-[#06090f] px-3.5 py-2.5 text-sm text-white focus:border-[#e5b963] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="lsr-cta-gold w-full rounded-xl py-3 text-xs sm:text-sm font-display font-bold tracking-wide disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Resetting Credentials...' : 'Reset Password & Rotate Sessions'}
            </button>
          </form>
        )}

        {/* Guest Mode Action + Policy Link */}
        <div className="mt-4 pt-4 border-t border-white/10 flex flex-col gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={handleGuestMode}
            className="lsr-btn-obsidian flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-[#f4d58d] cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5 text-[#e5b963]" />
            <span>Continue as Temporary Guest (Upgrade Later)</span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3 w-3 text-[#e5b963]" />
              <span>Policy v{policyStatus.policyVersion} accepted</span>
            </span>
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="text-[#f4d58d] hover:underline cursor-pointer"
            >
              Review Privacy Policy &amp; Terms
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
