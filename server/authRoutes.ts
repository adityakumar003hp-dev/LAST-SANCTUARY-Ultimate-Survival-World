import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import {
  AuthDatabase,
  CURRENT_POLICY_DOCUMENT,
  POLICY_VERSION,
  computeMaskedSecurityToken,
  hashSessionToken,
  isValid256DigitAccountKey,
  verifySecretScrypt,
  type DbSessionRow,
  type DbUserRow,
  type SurvivorProfilePayload,
} from './authDb.ts';

const AUTH_COOKIE_NAME = 'lsr_session';
const POLICY_COOKIE_NAME = 'lsr_policy_ack';

const REGISTERED_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const GUEST_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

interface RateEntry {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_FAILURES = 10;
const RATE_LOCK_MS = 5 * 60 * 1000;

export interface AuthenticatedContext {
  user: DbUserRow;
  session: DbSessionRow;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  const parts = header.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xfProto = req.headers['x-forwarded-proto'];
  if (typeof xfProto === 'string') {
    return xfProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

function buildCookieHeader(
  req: Request,
  name: string,
  value: string,
  maxAgeSeconds: number
): string {
  const https = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieHeader: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieHeader);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieHeader]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieHeader]);
  }
}

function setSessionCookie(req: Request, res: Response, rawToken: string, ttlMs: number): void {
  appendSetCookie(res, buildCookieHeader(req, AUTH_COOKIE_NAME, rawToken, ttlMs / 1000));
}

function clearSessionCookie(req: Request, res: Response): void {
  appendSetCookie(res, buildCookieHeader(req, AUTH_COOKIE_NAME, '', 0));
}

function signPolicyCookie(
  version: string,
  acceptedAtIso: string,
  signingKey: Buffer
): string {
  const payload = Buffer.from(
    JSON.stringify({ v: version, at: acceptedAtIso }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', signingKey).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyPolicyCookie(
  rawCookie: string | undefined,
  signingKey: Buffer
): { version: string; acceptedAt: string } | null {
  if (!rawCookie) return null;
  const dot = rawCookie.indexOf('.');
  if (dot <= 0) return null;
  const payload = rawCookie.slice(0, dot);
  const sig = rawCookie.slice(dot + 1);
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', signingKey).update(payload).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      v?: string;
      at?: string;
    };
    if (typeof parsed.v === 'string' && typeof parsed.at === 'string') {
      return { version: parsed.v, acceptedAt: parsed.at };
    }
  } catch {}
  return null;
}

function getExpectedHost(req: Request): string {
  const xfHost = req.headers['x-forwarded-host'];
  if (typeof xfHost === 'string' && xfHost.trim().length > 0) {
    return xfHost.split(',')[0].trim().toLowerCase();
  }
  return (req.headers.host || '').trim().toLowerCase();
}

function validateSameOriginMutation(req: Request): boolean {
  const expectedHost = getExpectedHost(req);
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim().length > 0) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (expectedHost && originHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  } else {
    // Non-browser curl/automated clients without Origin must provide custom header or referer match
    const referer = req.headers.referer;
    if (typeof referer === 'string' && referer.trim().length > 0) {
      try {
        const refHost = new URL(referer).host.toLowerCase();
        if (expectedHost && refHost !== expectedHost) return false;
      } catch {
        return false;
      }
    }
    const xrw = req.headers['x-requested-with'];
    if (xrw !== 'LastSanctuaryClient') {
      return false;
    }
  }
  return true;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim().length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'local';
}

function validateUsername(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: 'Username is required.' };
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 32) {
    return { ok: false, error: 'Username must be between 3 and 32 characters.' };
  }
  if (!/^[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return { ok: false, error: 'Username may only contain letters, numbers, underscores, hyphens, and periods.' };
  }
  if (/^guest[-_]/i.test(trimmed)) {
    return { ok: false, error: 'Registered usernames cannot start with the reserved GUEST prefix.' };
  }
  return { ok: true, value: trimmed };
}

function validateEmail(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: 'Email address is required.' };
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 160) {
    return { ok: false, error: 'Email address must be between 5 and 160 characters.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, value: trimmed };
}

function validatePassword(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: 'Password is required.' };
  if (raw.length < 8 || raw.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  return { ok: true, value: raw };
}

function serializeAuthUser(user: DbUserRow, sessionId?: string) {
  return {
    userId: user.user_id,
    username: user.username,
    email: user.email ?? null,
    isGuest: user.is_guest === 1,
    createdAt: user.created_at,
    accountStatus: user.account_status,
    sessionVersion: user.session_version,
    credentialVersion: user.credential_version ?? 1,
    credentialRotatedAt: user.credential_rotated_at ?? null,
    backupConfirmedAt: user.backup_confirmed_at ?? null,
    policyVersion: user.policy_version,
    policyAcceptedAt: user.policy_accepted_at,
    securityTokenMasked: sessionId
      ? computeMaskedSecurityToken(sessionId, user.is_guest === 1)
      : undefined,
  };
}

function getDeviceLabel(req: Request): string {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'Web Client';
  if (/Android/i.test(ua)) return 'Android Browser';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Safari / Web';
  if (/Edg\//i.test(ua)) return 'Microsoft Edge';
  if (/Firefox/i.test(ua)) return 'Mozilla Firefox';
  if (/Chrome/i.test(ua)) return 'Google Chrome';
  if (/Safari/i.test(ua)) return 'Apple Safari';
  if (/curl|node|undici/i.test(ua)) return 'API Client';
  return 'Desktop Browser';
}

function verifyReauthCredential(
  user: DbUserRow,
  body: { currentPassword?: unknown; currentAccountKey?: unknown }
): boolean {
  if (typeof body.currentPassword === 'string' && body.currentPassword.length > 0) {
    if (verifySecretScrypt(body.currentPassword, user.password_salt, user.password_hash)) {
      return true;
    }
  }
  if (isValid256DigitAccountKey(body.currentAccountKey)) {
    if (verifySecretScrypt(body.currentAccountKey, user.account_key_salt, user.account_key_hash)) {
      return true;
    }
  }
  return false;
}

export function createAuthRouter(db: AuthDatabase, signingKey: Buffer): Router {
  const router = express.Router();
  const rateTracker = new Map<string, RateEntry>();

  const checkRate = (bucketKey: string): { blocked: boolean; retryAfter: number } => {
    const now = Date.now();
    const entry = rateTracker.get(bucketKey);
    if (!entry) return { blocked: false, retryAfter: 0 };
    if (entry.lockedUntil > now) {
      return { blocked: true, retryAfter: Math.ceil((entry.lockedUntil - now) / 1000) };
    }
    if (now - entry.windowStart > RATE_WINDOW_MS) {
      rateTracker.delete(bucketKey);
    }
    return { blocked: false, retryAfter: 0 };
  };

  const recordFailure = (bucketKey: string): void => {
    const now = Date.now();
    const prev = rateTracker.get(bucketKey);
    if (!prev || now - prev.windowStart > RATE_WINDOW_MS) {
      rateTracker.set(bucketKey, { failures: 1, windowStart: now, lockedUntil: 0 });
      return;
    }
    const failures = prev.failures + 1;
    rateTracker.set(bucketKey, {
      failures,
      windowStart: prev.windowStart,
      lockedUntil: failures >= RATE_MAX_FAILURES ? now + RATE_LOCK_MS : 0,
    });
  };

  const clearFailures = (bucketKey: string): void => {
    rateTracker.delete(bucketKey);
  };

  // Global security headers & no-store caching on all auth/profile/save routes
  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      if (!validateSameOriginMutation(req)) {
        res.status(403).json({
          error: 'Origin validation failed. Cross-origin state mutations are blocked.',
        });
        return;
      }
    }
    next();
  });

  const resolveAuth = (req: Request): AuthenticatedContext | null => {
    const cookies = parseCookies(req);
    const rawToken = cookies[AUTH_COOKIE_NAME];
    if (!rawToken) return null;
    const verified = db.verifySessionToken(rawToken);
    if (!verified) return null;
    return verified;
  };

  const requireAuthenticated = (req: Request, res: Response, next: NextFunction): void => {
    const ctx = resolveAuth(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required. Your session has expired or was revoked.' });
      return;
    }
    (req as Request & { authCtx?: AuthenticatedContext }).authCtx = ctx;
    next();
  };

  const requireRegistered = (req: Request, res: Response, next: NextFunction): void => {
    const ctx = resolveAuth(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (ctx.user.is_guest === 1) {
      res.status(403).json({ error: 'This operation requires a permanent registered Survivor account.' });
      return;
    }
    (req as Request & { authCtx?: AuthenticatedContext }).authCtx = ctx;
    next();
  };

  const getPolicyStatus = (req: Request, user: DbUserRow | null) => {
    const cookies = parseCookies(req);
    const cookieAck = verifyPolicyCookie(cookies[POLICY_COOKIE_NAME], signingKey);
    const userAcceptedCurrent =
      Boolean(user && user.policy_version === POLICY_VERSION && user.policy_accepted_at);
    const cookieAcceptedCurrent =
      Boolean(cookieAck && cookieAck.version === POLICY_VERSION && cookieAck.acceptedAt);
    const acceptedAt = userAcceptedCurrent
      ? user!.policy_accepted_at
      : cookieAcceptedCurrent
        ? cookieAck!.acceptedAt
        : null;
    return {
      policyVersion: POLICY_VERSION,
      accepted: userAcceptedCurrent || cookieAcceptedCurrent,
      acceptedAt,
      requiresRenewal: Boolean(
        (user?.policy_version && user.policy_version !== POLICY_VERSION) ||
          (cookieAck?.version && cookieAck.version !== POLICY_VERSION)
      ),
    };
  };

  // --- 1. Privacy Policy Routes ---
  router.get('/policy/current', (req, res) => {
    const ctx = resolveAuth(req);
    const status = getPolicyStatus(req, ctx?.user ?? null);
    res.json({
      policy: CURRENT_POLICY_DOCUMENT,
      ...status,
    });
  });

  router.post('/policy/accept', (req, res) => {
    const body = req.body as { version?: unknown };
    const requestedVersion = typeof body?.version === 'string' ? body.version.trim() : POLICY_VERSION;
    if (requestedVersion !== POLICY_VERSION) {
      res.status(409).json({
        error: `Policy version mismatch. Please review current version ${POLICY_VERSION}.`,
        currentVersion: POLICY_VERSION,
      });
      return;
    }
    const acceptedAtIso = new Date().toISOString();
    const ctx = resolveAuth(req);
    if (ctx) {
      db.recordPolicyAcceptanceForUser(ctx.user.user_id, POLICY_VERSION, acceptedAtIso);
    } else {
      const signedVal = signPolicyCookie(POLICY_VERSION, acceptedAtIso, signingKey);
      db.recordAnonymousPolicyAcceptance(hashSessionToken(signedVal), POLICY_VERSION, acceptedAtIso);
    }
    const signedCookie = signPolicyCookie(POLICY_VERSION, acceptedAtIso, signingKey);
    appendSetCookie(res, buildCookieHeader(req, POLICY_COOKIE_NAME, signedCookie, 365 * 24 * 60 * 60));
    res.json({
      accepted: true,
      policyVersion: POLICY_VERSION,
      acceptedAt: acceptedAtIso,
    });
  });

  // --- 2. Session Introspection ---
  router.get('/auth/session', (req, res) => {
    const ctx = resolveAuth(req);
    const policy = getPolicyStatus(req, ctx?.user ?? null);
    if (!ctx) {
      res.json({
        authenticated: false,
        user: null,
        session: null,
        policy,
        cookieProtection: {
          httpOnly: true,
          secureOverHttps: isHttpsRequest(req),
          sameSite: isHttpsRequest(req) ? 'None; Partitioned' : 'Lax',
        },
      });
      return;
    }

    const profile = db.getProfile(ctx.user.user_id);
    const activeSessions = db.listActiveSessionsForUser(ctx.user.user_id, ctx.session.session_id);
    const credentialHistory =
      ctx.user.is_guest === 1 ? [] : db.listCredentialHistoryForUser(ctx.user.user_id);
    res.json({
      authenticated: true,
      user: serializeAuthUser(ctx.user, ctx.session.session_id),
      session: {
        sessionId: ctx.session.session_id,
        expiresAt: ctx.session.expires_at,
        deviceLabel: ctx.session.device_label,
      },
      activeSessions,
      credentialHistory,
      achievements: db.listAchievementsForUser(ctx.user.user_id),
      profile,
      policy,
      cookieProtection: {
        httpOnly: true,
        secureOverHttps: isHttpsRequest(req),
        sameSite: isHttpsRequest(req) ? 'None; Partitioned' : 'Lax',
      },
    });
  });

  // --- 3. Account Registration ---
  router.post('/auth/register', (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRate(`reg:${ip}`);
    if (rate.blocked) {
      res.setHeader('Retry-After', String(rate.retryAfter));
      res.status(429).json({ error: `Too many registration attempts. Retry in ${rate.retryAfter}s.` });
      return;
    }

    const body = req.body as {
      email?: unknown;
      username?: unknown;
      password?: unknown;
      policyAccepted?: unknown;
    };
    const eCheck = validateEmail(body?.email);
    if (!eCheck.ok) {
      res.status(400).json({ error: eCheck.error });
      return;
    }
    const uCheck = validateUsername(body?.username);
    if (!uCheck.ok) {
      res.status(400).json({ error: uCheck.error });
      return;
    }
    const pCheck = validatePassword(body?.password);
    if (!pCheck.ok) {
      res.status(400).json({ error: pCheck.error });
      return;
    }

    const policyStatus = getPolicyStatus(req, null);
    const policyAcceptedAt =
      policyStatus.acceptedAt || (body?.policyAccepted === true ? new Date().toISOString() : null);
    if (!policyAcceptedAt) {
      res.status(403).json({ error: 'Privacy Policy acceptance is required before creating an account.' });
      return;
    }

    if (db.getUserByEmail(eCheck.value)) {
      recordFailure(`reg:${ip}`);
      res.status(409).json({ error: 'An account with this email address is already registered.' });
      return;
    }

    if (db.getUserByUsername(uCheck.value)) {
      recordFailure(`reg:${ip}`);
      res.status(409).json({ error: 'That username is already registered. Choose another callsign.' });
      return;
    }

    const { user, accountKeyOnce, profile } = db.createRegisteredUser({
      username: uCheck.value,
      email: eCheck.value,
      password: pCheck.value,
      policyVersion: POLICY_VERSION,
      policyAcceptedAt,
    });

    const { rawToken, session } = db.createSession({
      userId: user.user_id,
      sessionVersion: user.session_version,
      isGuest: false,
      deviceLabel: getDeviceLabel(req),
      ttlMs: REGISTERED_SESSION_TTL_MS,
    });

    clearFailures(`reg:${ip}`);
    setSessionCookie(req, res, rawToken, REGISTERED_SESSION_TTL_MS);
    const signedPolicy = signPolicyCookie(POLICY_VERSION, policyAcceptedAt, signingKey);
    appendSetCookie(res, buildCookieHeader(req, POLICY_COOKIE_NAME, signedPolicy, 365 * 24 * 60 * 60));

    res.status(201).json({
      user: serializeAuthUser(user, session.session_id),
      accountKeyOnce,
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
      credentialHistory: db.listCredentialHistoryForUser(user.user_id),
      profile,
    });
  });

  // --- 4. Password Login (Email or Username + Password) ---
  router.post('/auth/login', (req, res) => {
    const ip = getClientIp(req);
    const body = req.body as { identifier?: unknown; username?: unknown; password?: unknown };
    const identifierRaw =
      typeof body?.identifier === 'string'
        ? body.identifier.trim()
        : typeof body?.username === 'string'
          ? body.username.trim()
          : '';
    const passwordRaw = typeof body?.password === 'string' ? body.password : '';

    const rateKey = `login:${ip}:${identifierRaw.toLowerCase()}`;
    const rate = checkRate(rateKey);
    if (rate.blocked) {
      res.setHeader('Retry-After', String(rate.retryAfter));
      res.status(429).json({ error: `Too many failed login attempts. Try again in ${rate.retryAfter}s.` });
      return;
    }

    if (!identifierRaw || !passwordRaw || passwordRaw.length > 128) {
      res.status(400).json({ error: 'Email or username and password are required.' });
      return;
    }

    const user = db.getUserByEmailOrUsername(identifierRaw);
    if (
      !user ||
      user.is_guest === 1 ||
      user.account_status !== 'active' ||
      !verifySecretScrypt(passwordRaw, user.password_salt, user.password_hash)
    ) {
      recordFailure(rateKey);
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }

    clearFailures(rateKey);
    const policyStatus = getPolicyStatus(req, user);
    if (policyStatus.accepted && user.policy_version !== POLICY_VERSION && policyStatus.acceptedAt) {
      db.recordPolicyAcceptanceForUser(user.user_id, POLICY_VERSION, policyStatus.acceptedAt);
    }

    const updatedUser = db.getUserById(user.user_id)!;
    const { rawToken, session } = db.createSession({
      userId: updatedUser.user_id,
      sessionVersion: updatedUser.session_version,
      isGuest: false,
      deviceLabel: getDeviceLabel(req),
      ttlMs: REGISTERED_SESSION_TTL_MS,
    });
    setSessionCookie(req, res, rawToken, REGISTERED_SESSION_TTL_MS);

    res.json({
      authenticated: true,
      user: serializeAuthUser(updatedUser, session.session_id),
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
      activeSessions: db.listActiveSessionsForUser(updatedUser.user_id, session.session_id),
      credentialHistory: db.listCredentialHistoryForUser(updatedUser.user_id),
      achievements: db.listAchievementsForUser(updatedUser.user_id),
      profile: db.getProfile(updatedUser.user_id),
      policy: getPolicyStatus(req, updatedUser),
      cookieProtection: {
        httpOnly: true,
        secureOverHttps: isHttpsRequest(req),
        sameSite: isHttpsRequest(req) ? 'None; Partitioned' : 'Lax',
      },
    });
  });

  // --- 5. 256-Digit Cryptographic Account-Credential Login ---
  router.post('/auth/login-key', (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `keylogin:${ip}`;
    const rate = checkRate(rateKey);
    if (rate.blocked) {
      res.setHeader('Retry-After', String(rate.retryAfter));
      res.status(429).json({ error: `Too many failed credential attempts. Try again in ${rate.retryAfter}s.` });
      return;
    }

    const body = req.body as { identifier?: unknown; username?: unknown; accountKey?: unknown };
    const identifierRaw =
      typeof body?.identifier === 'string'
        ? body.identifier.trim()
        : typeof body?.username === 'string'
          ? body.username.trim()
          : '';
    const cleanKey = typeof body?.accountKey === 'string' ? body.accountKey.replace(/\s+/g, '') : '';
    if (!isValid256DigitAccountKey(cleanKey)) {
      recordFailure(rateKey);
      res.status(400).json({ error: 'Account Credential must contain exactly 256 decimal digits (0–9).' });
      return;
    }

    const user = db.getUserByAccountKey(cleanKey);
    if (!user || user.is_guest === 1 || user.account_status !== 'active') {
      recordFailure(rateKey);
      res.status(401).json({ error: 'Invalid 256-digit cryptographic account credential.' });
      return;
    }

    if (identifierRaw.length > 0) {
      const idLower = identifierRaw.toLowerCase();
      const matchesUsername = user.username.toLowerCase() === idLower;
      const matchesEmail = Boolean(user.email && user.email.toLowerCase() === idLower);
      if (!matchesUsername && !matchesEmail) {
        recordFailure(rateKey);
        res.status(401).json({ error: 'Username/email does not match this 256-digit account credential.' });
        return;
      }
    }

    clearFailures(rateKey);
    const { rawToken, session } = db.createSession({
      userId: user.user_id,
      sessionVersion: user.session_version,
      isGuest: false,
      deviceLabel: getDeviceLabel(req),
      ttlMs: REGISTERED_SESSION_TTL_MS,
    });
    setSessionCookie(req, res, rawToken, REGISTERED_SESSION_TTL_MS);

    res.json({
      authenticated: true,
      user: serializeAuthUser(user, session.session_id),
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
      activeSessions: db.listActiveSessionsForUser(user.user_id, session.session_id),
      credentialHistory: db.listCredentialHistoryForUser(user.user_id),
      achievements: db.listAchievementsForUser(user.user_id),
      profile: db.getProfile(user.user_id),
      policy: getPolicyStatus(req, user),
      cookieProtection: {
        httpOnly: true,
        secureOverHttps: isHttpsRequest(req),
        sameSite: isHttpsRequest(req) ? 'None; Partitioned' : 'Lax',
      },
    });
  });

  // --- 6. Secure Password Recovery (Email/Username + 256-digit credential) ---
  router.post('/auth/recover-password', (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `recover:${ip}`;
    const rate = checkRate(rateKey);
    if (rate.blocked) {
      res.setHeader('Retry-After', String(rate.retryAfter));
      res.status(429).json({ error: `Too many recovery attempts. Try again in ${rate.retryAfter}s.` });
      return;
    }

    const body = req.body as {
      identifier?: unknown;
      username?: unknown;
      accountKey?: unknown;
      newPassword?: unknown;
    };
    const identifierRaw =
      typeof body?.identifier === 'string'
        ? body.identifier.trim()
        : typeof body?.username === 'string'
          ? body.username.trim()
          : '';
    const cleanKey = typeof body?.accountKey === 'string' ? body.accountKey.replace(/\s+/g, '') : '';
    const pCheck = validatePassword(body?.newPassword);

    if (!identifierRaw) {
      res.status(400).json({ error: 'Username or Email is required.' });
      return;
    }
    if (!isValid256DigitAccountKey(cleanKey)) {
      recordFailure(rateKey);
      res.status(400).json({ error: 'Account Credential must contain exactly 256 decimal digits.' });
      return;
    }
    if (!pCheck.ok) {
      res.status(400).json({ error: pCheck.error });
      return;
    }

    const user = db.getUserByEmailOrUsername(identifierRaw);
    if (
      !user ||
      user.is_guest === 1 ||
      user.account_status !== 'active' ||
      !verifySecretScrypt(cleanKey, user.account_key_salt, user.account_key_hash)
    ) {
      recordFailure(rateKey);
      res.status(401).json({ error: 'Account verification failed. Email/Username or 256-digit credential is incorrect.' });
      return;
    }

    clearFailures(rateKey);
    db.updatePasswordAndRevokeOtherSessions(user.user_id, pCheck.value);
    const updatedUser = db.getUserById(user.user_id)!;

    const { rawToken, session } = db.createSession({
      userId: updatedUser.user_id,
      sessionVersion: updatedUser.session_version,
      isGuest: false,
      deviceLabel: getDeviceLabel(req),
      ttlMs: REGISTERED_SESSION_TTL_MS,
    });
    setSessionCookie(req, res, rawToken, REGISTERED_SESSION_TTL_MS);

    res.json({
      recovered: true,
      sessionsRevoked: true,
      user: serializeAuthUser(updatedUser, session.session_id),
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
    });
  });

  // --- 7. Guest Session & Guest-to-Permanent Upgrade ---
  router.post('/auth/guest', (req, res) => {
    const policyStatus = getPolicyStatus(req, null);
    const { user, profile } = db.createGuestUser({
      policyVersion: policyStatus.accepted ? POLICY_VERSION : null,
      policyAcceptedAt: policyStatus.acceptedAt,
    });
    const { rawToken, session } = db.createSession({
      userId: user.user_id,
      sessionVersion: user.session_version,
      isGuest: true,
      deviceLabel: getDeviceLabel(req),
      ttlMs: GUEST_SESSION_TTL_MS,
    });
    setSessionCookie(req, res, rawToken, GUEST_SESSION_TTL_MS);
    res.status(201).json({
      authenticated: true,
      user: serializeAuthUser(user, session.session_id),
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
      activeSessions: db.listActiveSessionsForUser(user.user_id, session.session_id),
      credentialHistory: [],
      achievements: [],
      profile,
      policy: getPolicyStatus(req, user),
      cookieProtection: {
        httpOnly: true,
        secureOverHttps: isHttpsRequest(req),
        sameSite: isHttpsRequest(req) ? 'None; Partitioned' : 'Lax',
      },
    });
  });

  router.post('/auth/guest/rotate', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    if (ctx.user.is_guest !== 1) {
      res.status(400).json({ error: 'Only temporary guest sessions can burn and reset guest state.' });
      return;
    }
    const policyStatus = getPolicyStatus(req, ctx.user);
    db.deleteUserAndAllData(ctx.user.user_id);
    const { user, profile } = db.createGuestUser({
      policyVersion: policyStatus.accepted ? POLICY_VERSION : null,
      policyAcceptedAt: policyStatus.acceptedAt,
    });
    const { rawToken, session } = db.createSession({
      userId: user.user_id,
      sessionVersion: user.session_version,
      isGuest: true,
      deviceLabel: getDeviceLabel(req),
      ttlMs: GUEST_SESSION_TTL_MS,
    });
    setSessionCookie(req, res, rawToken, GUEST_SESSION_TTL_MS);
    res.json({
      authenticated: true,
      user: serializeAuthUser(user, session.session_id),
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
      activeSessions: db.listActiveSessionsForUser(user.user_id, session.session_id),
      credentialHistory: [],
      achievements: [],
      profile,
      policy: getPolicyStatus(req, user),
      cookieProtection: {
        httpOnly: true,
        secureOverHttps: isHttpsRequest(req),
        sameSite: isHttpsRequest(req) ? 'None; Partitioned' : 'Lax',
      },
    });
  });

  router.post('/auth/upgrade-guest', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    if (ctx.user.is_guest !== 1) {
      res.status(400).json({ error: 'Account is already permanently registered.' });
      return;
    }
    const body = req.body as {
      email?: unknown;
      username?: unknown;
      password?: unknown;
      confirmGuestTransfer?: unknown;
      transferProgress?: unknown;
    };
    if (body?.confirmGuestTransfer !== true) {
      res.status(400).json({ error: 'Explicit confirmation is required before upgrading guest progress.' });
      return;
    }
    const eCheck = validateEmail(body?.email);
    if (!eCheck.ok) {
      res.status(400).json({ error: eCheck.error });
      return;
    }
    const uCheck = validateUsername(body?.username);
    if (!uCheck.ok) {
      res.status(400).json({ error: uCheck.error });
      return;
    }
    const pCheck = validatePassword(body?.password);
    if (!pCheck.ok) {
      res.status(400).json({ error: pCheck.error });
      return;
    }
    if (db.getUserByEmail(eCheck.value)) {
      res.status(409).json({ error: 'An account with this email address is already registered.' });
      return;
    }
    if (db.getUserByUsername(uCheck.value)) {
      res.status(409).json({ error: 'That username is already registered.' });
      return;
    }

    const policyStatus = getPolicyStatus(req, ctx.user);
    const acceptedAt = policyStatus.acceptedAt || new Date().toISOString();
    const { user, accountKeyOnce, profile } = db.upgradeGuestToRegistered({
      guestUserId: ctx.user.user_id,
      username: uCheck.value,
      email: eCheck.value,
      password: pCheck.value,
      transferGuestSaves: body?.transferProgress !== false,
      policyVersion: POLICY_VERSION,
      policyAcceptedAt: acceptedAt,
    });

    const { rawToken, session } = db.createSession({
      userId: user.user_id,
      sessionVersion: user.session_version,
      isGuest: false,
      deviceLabel: getDeviceLabel(req),
      ttlMs: REGISTERED_SESSION_TTL_MS,
    });
    setSessionCookie(req, res, rawToken, REGISTERED_SESSION_TTL_MS);

    res.status(201).json({
      upgraded: true,
      user: serializeAuthUser(user, session.session_id),
      accountKeyOnce,
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
      credentialHistory: db.listCredentialHistoryForUser(user.user_id),
      profile,
    });
  });

  // --- 8. Sensitive Account Operations (Reauthentication Required) ---
  router.post('/auth/confirm-credential-backup', requireRegistered, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const confirmedAt = db.confirmCredentialBackup(ctx.user.user_id);
    res.json({ confirmedAt });
  });

  router.post('/auth/rotate-key', requireRegistered, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const body = req.body as { currentPassword?: unknown; currentAccountKey?: unknown };
    if (!verifyReauthCredential(ctx.user, body)) {
      res.status(403).json({
        error: 'Reauthentication required. Provide your current password or 256-digit Account Credential.',
      });
      return;
    }
    const { accountKeyOnce, credentialVersion, rotatedAt } = db.rotateAccountKey(ctx.user.user_id);
    const rotated = db.rotateSession(ctx.session.session_id, getDeviceLabel(req), REGISTERED_SESSION_TTL_MS);
    if (rotated) {
      setSessionCookie(req, res, rotated.rawToken, REGISTERED_SESSION_TTL_MS);
    }
    res.json({
      rotated: true,
      accountKeyOnce,
      credentialVersion,
      rotatedAt,
      credentialHistory: db.listCredentialHistoryForUser(ctx.user.user_id),
      session: rotated
        ? {
            sessionId: rotated.session.session_id,
            expiresAt: rotated.session.expires_at,
            deviceLabel: rotated.session.device_label,
          }
        : null,
    });
  });

  router.post('/auth/change-password', requireRegistered, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const body = req.body as { currentPassword?: unknown; currentAccountKey?: unknown; newPassword?: unknown };
    if (!verifyReauthCredential(ctx.user, body)) {
      res.status(403).json({
        error: 'Reauthentication required. Provide your current password or 256-digit Account Credential.',
      });
      return;
    }
    const pCheck = validatePassword(body?.newPassword);
    if (!pCheck.ok) {
      res.status(400).json({ error: pCheck.error });
      return;
    }
    db.updatePasswordAndRevokeOtherSessions(ctx.user.user_id, pCheck.value);
    const updatedUser = db.getUserById(ctx.user.user_id)!;
    const { rawToken, session } = db.createSession({
      userId: updatedUser.user_id,
      sessionVersion: updatedUser.session_version,
      isGuest: false,
      deviceLabel: getDeviceLabel(req),
      ttlMs: REGISTERED_SESSION_TTL_MS,
    });
    setSessionCookie(req, res, rawToken, REGISTERED_SESSION_TTL_MS);
    res.json({
      updated: true,
      sessionVersion: updatedUser.session_version,
      session: {
        sessionId: session.session_id,
        expiresAt: session.expires_at,
        deviceLabel: session.device_label,
      },
    });
  });

  router.post('/auth/delete-account', requireRegistered, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const body = req.body as {
      currentPassword?: unknown;
      currentAccountKey?: unknown;
      confirmPhrase?: unknown;
    };
    if (body?.confirmPhrase !== 'DELETE') {
      res.status(400).json({ error: 'Type DELETE to confirm permanent account removal.' });
      return;
    }
    if (!verifyReauthCredential(ctx.user, body)) {
      res.status(403).json({ error: 'Reauthentication failed. Provide your current password or 256-digit Account Key.' });
      return;
    }
    db.deleteUserAndAllData(ctx.user.user_id);
    clearSessionCookie(req, res);
    res.json({ deleted: true });
  });

  // --- 9. Session Rotation, Individual Revocation, Logout & Global Logout ---
  router.post('/auth/rotate-session', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const ttl = ctx.user.is_guest === 1 ? GUEST_SESSION_TTL_MS : REGISTERED_SESSION_TTL_MS;
    const rotated = db.rotateSession(ctx.session.session_id, getDeviceLabel(req), ttl);
    if (!rotated) {
      res.status(401).json({ error: 'Session could not be rotated.' });
      return;
    }
    setSessionCookie(req, res, rotated.rawToken, ttl);
    res.json({
      rotated: true,
      session: {
        sessionId: rotated.session.session_id,
        expiresAt: rotated.session.expires_at,
      },
      activeSessions: db.listActiveSessionsForUser(ctx.user.user_id, rotated.session.session_id),
    });
  });

  router.post('/auth/sessions/:sessionId/revoke', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const targetId = String(req.params.sessionId || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'Session ID required.' });
      return;
    }
    const revoked = db.revokeSessionById(targetId, ctx.user.user_id);
    if (!revoked) {
      res.status(404).json({ error: 'Active session not found for this account.' });
      return;
    }
    const revokedSelf = targetId === ctx.session.session_id;
    if (revokedSelf) {
      clearSessionCookie(req, res);
    }
    res.json({
      revoked: true,
      revokedCurrentSession: revokedSelf,
      activeSessions: revokedSelf ? [] : db.listActiveSessionsForUser(ctx.user.user_id, ctx.session.session_id),
    });
  });

  router.post('/auth/logout', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    db.revokeSessionById(ctx.session.session_id, ctx.user.user_id);
    clearSessionCookie(req, res);
    res.json({ loggedOut: true });
  });

  router.post('/auth/logout-all', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const count = db.revokeAllUserSessions(ctx.user.user_id);
    clearSessionCookie(req, res);
    res.json({
      loggedOutAll: true,
      revokedCount: count,
    });
  });

  // --- 10. Per-User Survivor Profile Routes ---
  router.get('/profile', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const profile = db.getProfile(ctx.user.user_id);
    if (!profile) {
      res.status(404).json({ error: 'Survivor profile not found.' });
      return;
    }
    res.json({
      user: serializeAuthUser(ctx.user, ctx.session.session_id),
      profile,
      activeSessions: db.listActiveSessionsForUser(ctx.user.user_id, ctx.session.session_id),
      credentialHistory:
        ctx.user.is_guest === 1 ? [] : db.listCredentialHistoryForUser(ctx.user.user_id),
      achievements: db.listAchievementsForUser(ctx.user.user_id),
    });
  });

  router.put('/profile', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const existing = db.getProfile(ctx.user.user_id);
    if (!existing) {
      res.status(404).json({ error: 'Survivor profile not found.' });
      return;
    }
    const body = req.body as Partial<SurvivorProfilePayload>;
    const updated: SurvivorProfilePayload = {
      ...existing,
      avatar: typeof body.avatar === 'string' && body.avatar.length <= 48 ? body.avatar : existing.avatar,
      designation:
        typeof body.designation === 'string' && body.designation.trim().length > 0
          ? body.designation.trim().slice(0, 48)
          : existing.designation,
      bio: typeof body.bio === 'string' ? body.bio.slice(0, 320) : existing.bio,
      originRegion:
        typeof body.originRegion === 'string' && body.originRegion.trim().length > 0
          ? body.originRegion.trim().slice(0, 80)
          : existing.originRegion,
      settings: body.settings && typeof body.settings === 'object'
        ? { ...existing.settings, ...body.settings }
        : existing.settings,
      statistics: body.statistics && typeof body.statistics === 'object'
        ? { ...existing.statistics, ...body.statistics }
        : existing.statistics,
      survivalProgression: body.survivalProgression && typeof body.survivalProgression === 'object'
        ? { ...existing.survivalProgression, ...body.survivalProgression }
        : existing.survivalProgression,
      storyProgress: body.storyProgress && typeof body.storyProgress === 'object'
        ? { ...existing.storyProgress, ...body.storyProgress }
        : existing.storyProgress,
      inventorySnapshot: body.inventorySnapshot && typeof body.inventorySnapshot === 'object'
        ? { ...existing.inventorySnapshot, ...body.inventorySnapshot }
        : existing.inventorySnapshot,
      vehiclesSnapshot: body.vehiclesSnapshot && typeof body.vehiclesSnapshot === 'object'
        ? { ...existing.vehiclesSnapshot, ...body.vehiclesSnapshot }
        : existing.vehiclesSnapshot,
      achievementsUnlocked: Array.isArray(body.achievementsUnlocked)
        ? body.achievementsUnlocked
        : existing.achievementsUnlocked,
      friends: Array.isArray(body.friends) ? body.friends : existing.friends,
      level: typeof body.level === 'number' && Number.isFinite(body.level) ? Math.max(1, body.level) : existing.level,
      xp: typeof body.xp === 'number' && Number.isFinite(body.xp) ? Math.max(0, body.xp) : existing.xp,
      xpToNextLevel:
        typeof body.xpToNextLevel === 'number' && Number.isFinite(body.xpToNextLevel)
          ? Math.max(50, body.xpToNextLevel)
          : existing.xpToNextLevel,
      // Immutable ownership fields always enforced server-side
      userId: ctx.user.user_id,
      username: ctx.user.username,
      isGuest: ctx.user.is_guest === 1,
      updatedAt: new Date().toISOString(),
    };
    db.saveProfile(updated);
    res.json({ profile: updated });
  });

  // --- 11. Per-User Save Slots (Strict Ownership Enforcement) ---
  router.get('/saves', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const slots = db.listSaveSlotsForUser(ctx.user.user_id);
    res.json({
      userId: ctx.user.user_id,
      isGuest: ctx.user.is_guest === 1,
      saves: slots,
    });
  });

  router.get('/saves/:saveId', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const saveId = String(req.params.saveId || '').trim();
    const record = db.getSaveForUser(ctx.user.user_id, saveId);
    if (!record) {
      res.status(404).json({ error: 'Save slot not found for this Survivor account.' });
      return;
    }
    res.json({ save: record });
  });

  router.put('/saves/:saveId', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const saveId = String(req.params.saveId || '').trim().slice(0, 64);
    if (!saveId || !/^[a-zA-Z0-9_-]+$/.test(saveId)) {
      res.status(400).json({ error: 'Invalid save slot ID.' });
      return;
    }
    const body = req.body as { worldState?: Record<string, unknown> };
    const worldState = body?.worldState;
    if (!worldState || typeof worldState !== 'object' || Array.isArray(worldState)) {
      res.status(400).json({ error: 'Valid survival save payload is required.' });
      return;
    }

    const meta = (worldState.metadata as Record<string, unknown> | undefined) || {};
    const rawName = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim().slice(0, 80) : saveId;
    const isGuest = ctx.user.is_guest === 1;
    const saveName = isGuest && !rawName.startsWith('[TEMP]') ? `[TEMP] ${rawName}` : rawName;
    const survivalDay =
      typeof worldState.dayCount === 'number' && Number.isFinite(worldState.dayCount)
        ? Math.max(1, Math.floor(worldState.dayCount))
        : 1;
    const saveTimestamp =
      typeof meta.timestamp === 'number' && Number.isFinite(meta.timestamp) ? meta.timestamp : Date.now();

    const storyProgression: Record<string, unknown> = {
      campaignDay: meta.campaignDay ?? survivalDay,
      missionNumber: meta.missionNumber ?? null,
      missionTitle: meta.missionTitle ?? null,
      checkpointId: meta.checkpointId ?? null,
      progressPercent: meta.progressPercent ?? 0,
      isFreeExploration: Boolean(meta.isFreeExploration),
      storyCheckpoint: worldState.storyCheckpoint ?? null,
      unlockedFacilities: worldState.unlockedFacilities ?? [],
    };

    db.upsertSaveForUser({
      userId: ctx.user.user_id,
      saveId,
      saveName,
      survivalDay,
      storyProgression,
      worldState,
      saveTimestamp,
      isTemporary: isGuest,
    });

    res.json({
      saved: true,
      saveId,
      saveName,
      isTemporary: isGuest,
      saveTimestamp,
    });
  });

  router.patch('/saves/:saveId/rename', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const saveId = String(req.params.saveId || '').trim();
    const body = req.body as { name?: unknown };
    const nextName = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (!nextName) {
      res.status(400).json({ error: 'Save name cannot be empty.' });
      return;
    }
    const finalName = ctx.user.is_guest === 1 && !nextName.startsWith('[TEMP]') ? `[TEMP] ${nextName}` : nextName;
    const ok = db.renameSaveForUser(ctx.user.user_id, saveId, finalName);
    if (!ok) {
      res.status(404).json({ error: 'Save slot not found for this Survivor account.' });
      return;
    }
    res.json({ renamed: true, saveId, saveName: finalName });
  });

  router.delete('/saves/:saveId', requireAuthenticated, (req, res) => {
    const ctx = (req as Request & { authCtx: AuthenticatedContext }).authCtx;
    const saveId = String(req.params.saveId || '').trim();
    const ok = db.deleteSaveForUser(ctx.user.user_id, saveId);
    if (!ok) {
      res.status(404).json({ error: 'Save slot not found for this Survivor account.' });
      return;
    }
    res.json({ deleted: true, saveId });
  });

  return router;
}
