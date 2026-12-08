import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { AuthDatabase, loadOrInitServerSecrets } from './server/authDb.ts';
import { createAuthRouter } from './server/authRoutes.ts';

interface OwnerVaultPayload {
  projectName: string;
  ownerDisplay: string;
  studentTrack: string;
  hubCategory: string;
  ownerCredential: {
    username: string;
    email: string;
    password: string;
  };
  adminPanelAuth: {
    password: string;
    secretCode: string;
  };
  emergencyLockdown: {
    ownerKey: string;
  };
  extraNotes: string;
  updatedAtIso: string;
}

interface EncryptedVaultEnvelope {
  saltB64: string;
  ivB64: string;
  tagB64: string;
  ciphertextB64: string;
  updatedAtIso: string;
}

interface ScryptPasswordHash {
  saltHex: string;
  hashHex: string;
}

interface DiskVaultFile {
  version: number;
  authHash: ScryptPasswordHash | null;
  vaultEnvelope: EncryptedVaultEnvelope | null;
}

interface ActiveSession {
  jti: string;
  exp: number;
  vaultKey: Buffer;
}

interface RateLimitState {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 30 * 60 * 1000;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_FAILURES = 8;
const RATE_LOCK_MS = 5 * 60 * 1000;

function resolveWritableDataDir(): string {
  const candidates = [
    process.env.SANCTUARY_DATA_DIR?.trim(),
    path.resolve(process.cwd(), '.data'),
    path.join(os.tmpdir(), 'last-sanctuary-data'),
  ].filter((d): d is string => Boolean(d));

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next writable candidate
    }
  }
  return path.join(os.tmpdir(), 'last-sanctuary-data');
}

const DATA_DIR = resolveWritableDataDir();
const VAULT_FILE_PATH = path.resolve(DATA_DIR, 'owner-vault.enc.json');
const AUTH_DB_PATH = path.resolve(DATA_DIR, 'last-sanctuary.sqlite');

const SERVER_SECRETS = loadOrInitServerSecrets(DATA_DIR);
const SESSION_SIGNING_KEY: Buffer = SERVER_SECRETS.sessionSigningKey;
const authDb = new AuthDatabase(AUTH_DB_PATH, SERVER_SECRETS.keyLookupPepper);

const activeSessions = new Map<string, ActiveSession>();
const revokedTokens = new Map<string, number>();
const failedLoginTracker = new Map<string, RateLimitState>();

function createEmptyVaultPayload(): OwnerVaultPayload {
  return {
    projectName: 'The Playduochess Website',
    ownerDisplay: 'Aditya',
    studentTrack: 'Class 11 student project',
    hubCategory: 'Multi-Gaming-Hub',
    ownerCredential: {
      username: '',
      email: '',
      password: '',
    },
    adminPanelAuth: {
      password: '',
      secretCode: '',
    },
    emergencyLockdown: {
      ownerKey: '',
    },
    extraNotes: '',
    updatedAtIso: new Date().toISOString(),
  };
}

function asBoundedString(val: unknown, maxLen: number, trim = true): string {
  if (typeof val !== 'string') return '';
  const cleaned = trim ? val.trim() : val;
  return cleaned.slice(0, maxLen);
}

function sanitizeVaultPayload(raw: unknown): OwnerVaultPayload {
  const defaults = createEmptyVaultPayload();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const ownerCred =
    obj.ownerCredential && typeof obj.ownerCredential === 'object' && !Array.isArray(obj.ownerCredential)
      ? (obj.ownerCredential as Record<string, unknown>)
      : {};
  const adminAuth =
    obj.adminPanelAuth && typeof obj.adminPanelAuth === 'object' && !Array.isArray(obj.adminPanelAuth)
      ? (obj.adminPanelAuth as Record<string, unknown>)
      : {};
  const lockdown =
    obj.emergencyLockdown && typeof obj.emergencyLockdown === 'object' && !Array.isArray(obj.emergencyLockdown)
      ? (obj.emergencyLockdown as Record<string, unknown>)
      : {};

  return {
    projectName: asBoundedString(obj.projectName, 120) || defaults.projectName,
    ownerDisplay: asBoundedString(obj.ownerDisplay, 64) || defaults.ownerDisplay,
    studentTrack: asBoundedString(obj.studentTrack, 120) || defaults.studentTrack,
    hubCategory: asBoundedString(obj.hubCategory, 120) || defaults.hubCategory,
    ownerCredential: {
      username: asBoundedString(ownerCred.username, 160),
      email: asBoundedString(ownerCred.email, 160),
      password: asBoundedString(ownerCred.password, 256, false),
    },
    adminPanelAuth: {
      password: asBoundedString(adminAuth.password, 256, false),
      secretCode: asBoundedString(adminAuth.secretCode, 128),
    },
    emergencyLockdown: {
      ownerKey: asBoundedString(lockdown.ownerKey, 256),
    },
    extraNotes: asBoundedString(obj.extraNotes, 4096, false),
    updatedAtIso: new Date().toISOString(),
  };
}

function getEnvPasscode(): string | null {
  const raw = process.env.OWNER_VAULT_PASSCODE;
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readDiskVault(): DiskVaultFile {
  try {
    if (!fs.existsSync(VAULT_FILE_PATH)) {
      return { version: 1, authHash: null, vaultEnvelope: null };
    }
    const text = fs.readFileSync(VAULT_FILE_PATH, 'utf8');
    const parsed = JSON.parse(text) as Partial<DiskVaultFile>;
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      authHash:
        parsed.authHash &&
        typeof parsed.authHash.saltHex === 'string' &&
        typeof parsed.authHash.hashHex === 'string'
          ? parsed.authHash
          : null,
      vaultEnvelope:
        parsed.vaultEnvelope &&
        typeof parsed.vaultEnvelope.saltB64 === 'string' &&
        typeof parsed.vaultEnvelope.ivB64 === 'string' &&
        typeof parsed.vaultEnvelope.tagB64 === 'string' &&
        typeof parsed.vaultEnvelope.ciphertextB64 === 'string'
          ? parsed.vaultEnvelope
          : null,
    };
  } catch {
    return { version: 1, authHash: null, vaultEnvelope: null };
  }
}

function writeDiskVault(next: DiskVaultFile): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tempPath = path.resolve(DATA_DIR, `owner-vault.${crypto.randomBytes(6).toString('hex')}.tmp`);
  fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), { mode: 0o600 });
  fs.renameSync(tempPath, VAULT_FILE_PATH);
}

function hashPasswordScrypt(password: string): ScryptPasswordHash {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashBuf = crypto.scryptSync(password, saltHex, 64, { N: 16384, r: 8, p: 1 });
  return {
    saltHex,
    hashHex: hashBuf.toString('hex'),
  };
}

function verifyPasswordScrypt(password: string, stored: ScryptPasswordHash): boolean {
  const candidate = crypto.scryptSync(password, stored.saltHex, 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(stored.hashHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function verifyConstantTimeString(a: string, b: string): boolean {
  const da = crypto.createHash('sha256').update(a).digest();
  const db = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(da, db);
}

function deriveVaultKey(password: string, salt: Buffer): Buffer {
  return crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
}

function encryptEnvelopeWithKey(payload: OwnerVaultPayload, key: Buffer, salt: Buffer): EncryptedVaultEnvelope {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    saltB64: salt.toString('base64'),
    ivB64: iv.toString('base64'),
    tagB64: tag.toString('base64'),
    ciphertextB64: encrypted.toString('base64'),
    updatedAtIso: payload.updatedAtIso,
  };
}

function decryptEnvelopeWithPassword(
  envelope: EncryptedVaultEnvelope,
  password: string
): { payload: OwnerVaultPayload; key: Buffer; salt: Buffer } | null {
  try {
    const salt = Buffer.from(envelope.saltB64, 'base64');
    const iv = Buffer.from(envelope.ivB64, 'base64');
    const tag = Buffer.from(envelope.tagB64, 'base64');
    const ciphertext = Buffer.from(envelope.ciphertextB64, 'base64');
    const key = deriveVaultKey(password, salt);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const payload = sanitizeVaultPayload(JSON.parse(decrypted));
    return { payload, key, salt };
  } catch {
    return null;
  }
}

function decryptEnvelopeWithSessionKey(envelope: EncryptedVaultEnvelope, key: Buffer): OwnerVaultPayload | null {
  try {
    const iv = Buffer.from(envelope.ivB64, 'base64');
    const tag = Buffer.from(envelope.tagB64, 'base64');
    const ciphertext = Buffer.from(envelope.ciphertextB64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return sanitizeVaultPayload(JSON.parse(decrypted));
  } catch {
    return null;
  }
}

function signBearerToken(jti: string, exp: number): string {
  const payloadB64 = Buffer.from(
    JSON.stringify({ sub: 'owner-aditya', iat: Date.now(), exp, jti }),
    'utf8'
  ).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [jti, session] of activeSessions.entries()) {
    if (session.exp <= now) {
      session.vaultKey.fill(0);
      activeSessions.delete(jti);
    }
  }
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(jti);
    }
  }
}

function createSession(vaultKey: Buffer): { token: string; expiresInMs: number; session: ActiveSession } {
  pruneExpiredSessions();
  const jti = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + SESSION_TTL_MS;
  const session: ActiveSession = { jti, exp, vaultKey: Buffer.from(vaultKey) };
  activeSessions.set(jti, session);
  return {
    token: signBearerToken(jti, exp),
    expiresInMs: SESSION_TTL_MS,
    session,
  };
}

function authenticateBearer(req: Request): ActiveSession | null {
  pruneExpiredSessions();
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
      jti?: string;
    };
    if (parsed.sub !== 'owner-aditya' || typeof parsed.exp !== 'number' || typeof parsed.jti !== 'string') {
      return null;
    }
    if (parsed.exp <= Date.now() || revokedTokens.has(parsed.jti)) {
      return null;
    }
    const session = activeSessions.get(parsed.jti);
    if (!session || session.exp <= Date.now()) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim().length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'local';
}

function checkRateLimit(ip: string): { blocked: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const state = failedLoginTracker.get(ip);
  if (!state) return { blocked: false, retryAfterSeconds: 0 };
  if (state.lockedUntil > now) {
    return { blocked: true, retryAfterSeconds: Math.ceil((state.lockedUntil - now) / 1000) };
  }
  if (now - state.windowStart > RATE_WINDOW_MS) {
    failedLoginTracker.delete(ip);
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const prev = failedLoginTracker.get(ip);
  if (!prev || now - prev.windowStart > RATE_WINDOW_MS) {
    failedLoginTracker.set(ip, { failures: 1, windowStart: now, lockedUntil: 0 });
    return;
  }
  const failures = prev.failures + 1;
  failedLoginTracker.set(ip, {
    failures,
    windowStart: prev.windowStart,
    lockedUntil: failures >= RATE_MAX_FAILURES ? now + RATE_LOCK_MS : 0,
  });
}

function clearAuthFailures(ip: string): void {
  failedLoginTracker.delete(ip);
}

function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const session = authenticateBearer(req);
  if (!session) {
    res.status(401).json({ error: 'Security session expired or invalid. Please sign in again.' });
    return;
  }
  (req as Request & { ownerSession?: ActiveSession }).ownerSession = session;
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use('/api/saves', express.json({ limit: '16mb' }));
  app.use(express.json({ limit: '256kb' }));

  app.use('/api', createAuthRouter(authDb, SESSION_SIGNING_KEY));

  app.use('/api/owner-vault', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // 1. Security Status
  app.get('/api/owner-vault/status', (_req, res) => {
    const envPasscode = getEnvPasscode();
    const disk = readDiskVault();
    const source = envPasscode ? 'env' : disk.authHash ? 'claimed' : 'unclaimed';
    res.json({
      configured: source !== 'unclaimed',
      source,
      hasVaultData: Boolean(disk.vaultEnvelope),
    });
  });

  // 2. First-Run Security Claim / Setup (atomically locks once claimed or when env passcode is configured)
  app.post('/api/owner-vault/setup', (req, res) => {
    const envPasscode = getEnvPasscode();
    const disk = readDiskVault();
    if (envPasscode || disk.authHash) {
      res.status(409).json({
        error: 'Owner security password is already configured. Please sign in to unlock.',
      });
      return;
    }

    const body = req.body as { password?: unknown; records?: unknown };
    const password = typeof body?.password === 'string' ? body.password : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Security password must be between 6 and 128 characters.' });
      return;
    }

    const records = sanitizeVaultPayload(body?.records);
    const authHash = hashPasswordScrypt(password);
    const encSalt = crypto.randomBytes(16);
    const vaultKey = deriveVaultKey(password, encSalt);
    const vaultEnvelope = encryptEnvelopeWithKey(records, vaultKey, encSalt);

    writeDiskVault({
      version: 1,
      authHash,
      vaultEnvelope,
    });

    const { token, expiresInMs } = createSession(vaultKey);
    vaultKey.fill(0);

    res.status(201).json({
      token,
      expiresInMs,
      source: 'claimed',
      records,
    });
  });

  // 3. Direct Security Password Sign-In
  app.post('/api/owner-vault/login', (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (rate.blocked) {
      res.status(429).json({
        error: `Too many failed security attempts. Try again in ${rate.retryAfterSeconds}s.`,
      });
      return;
    }

    const body = req.body as { password?: unknown };
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password || password.length > 128) {
      res.status(400).json({ error: 'Please enter a valid security password.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    const disk = readDiskVault();

    if (!envPasscode && !disk.authHash) {
      res.status(409).json({ error: 'Owner security password has not been set up yet.' });
      return;
    }

    let valid = false;
    const source: 'env' | 'claimed' = envPasscode ? 'env' : 'claimed';

    if (envPasscode) {
      valid = verifyConstantTimeString(password, envPasscode);
    } else if (disk.authHash) {
      valid = verifyPasswordScrypt(password, disk.authHash);
    }

    if (!valid) {
      recordAuthFailure(ip);
      res.status(401).json({ error: 'Incorrect owner security password.' });
      return;
    }

    clearAuthFailures(ip);

    let records: OwnerVaultPayload;
    let vaultKey: Buffer;
    let needsRecoveryNotice = false;

    if (disk.vaultEnvelope) {
      const opened = decryptEnvelopeWithPassword(disk.vaultEnvelope, password);
      if (opened) {
        records = opened.payload;
        vaultKey = opened.key;
      } else {
        // Env passcode was changed after earlier vault creation: bind session key to current env passcode
        const freshSalt = crypto.randomBytes(16);
        vaultKey = deriveVaultKey(password, freshSalt);
        records = createEmptyVaultPayload();
        needsRecoveryNotice = true;
      }
    } else {
      const freshSalt = crypto.randomBytes(16);
      vaultKey = deriveVaultKey(password, freshSalt);
      records = createEmptyVaultPayload();
      const envelope = encryptEnvelopeWithKey(records, vaultKey, freshSalt);
      writeDiskVault({
        version: 1,
        authHash: disk.authHash,
        vaultEnvelope: envelope,
      });
    }

    const { token, expiresInMs } = createSession(vaultKey);
    vaultKey.fill(0);

    res.json({
      token,
      expiresInMs,
      source,
      records,
      needsRecoveryNotice,
    });
  });

  // 4. Read Decrypted Records (Bearer token required)
  app.get('/api/owner-vault/records', requireAuth, (req, res) => {
    const session = (req as Request & { ownerSession: ActiveSession }).ownerSession;
    const disk = readDiskVault();
    const envPasscode = getEnvPasscode();
    const source = envPasscode ? 'env' : 'claimed';

    if (!disk.vaultEnvelope) {
      res.json({ records: createEmptyVaultPayload(), source });
      return;
    }

    const records = decryptEnvelopeWithSessionKey(disk.vaultEnvelope, session.vaultKey);
    if (!records) {
      res.json({ records: createEmptyVaultPayload(), source, needsRecoveryNotice: true });
      return;
    }

    res.json({ records, source });
  });

  // 5. Save Updated Records & Optional Password Rotation (Bearer token required)
  app.put('/api/owner-vault/records', requireAuth, (req, res) => {
    const session = (req as Request & { ownerSession: ActiveSession }).ownerSession;
    const body = req.body as { records?: unknown; newPassword?: unknown };
    const records = sanitizeVaultPayload(body?.records);

    const disk = readDiskVault();
    const envPasscode = getEnvPasscode();
    const source = envPasscode ? 'env' : 'claimed';

    let nextAuthHash = disk.authHash;
    let nextSalt: Buffer;
    let nextKey: Buffer;

    const requestedPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    if (requestedPassword.length > 0) {
      if (source === 'env') {
        res.status(400).json({
          error: 'Password is managed via environment secret OWNER_VAULT_PASSCODE.',
        });
        return;
      }
      if (requestedPassword.length < 6 || requestedPassword.length > 128) {
        res.status(400).json({ error: 'New security password must be 6 to 128 characters.' });
        return;
      }
      nextAuthHash = hashPasswordScrypt(requestedPassword);
      nextSalt = crypto.randomBytes(16);
      nextKey = deriveVaultKey(requestedPassword, nextSalt);
      session.vaultKey.fill(0);
      session.vaultKey = Buffer.from(nextKey);
    } else if (disk.vaultEnvelope) {
      // Reuse existing encryption salt if compatible with current session key, else generate fresh salt
      const compatible = decryptEnvelopeWithSessionKey(disk.vaultEnvelope, session.vaultKey);
      if (compatible) {
        nextSalt = Buffer.from(disk.vaultEnvelope.saltB64, 'base64');
        nextKey = session.vaultKey;
      } else {
        // Re-seed salt using env passcode
        const activePass = envPasscode ?? '';
        nextSalt = crypto.randomBytes(16);
        nextKey = activePass ? deriveVaultKey(activePass, nextSalt) : session.vaultKey;
        if (activePass) {
          session.vaultKey.fill(0);
          session.vaultKey = Buffer.from(nextKey);
        }
      }
    } else {
      nextSalt = crypto.randomBytes(16);
      nextKey = session.vaultKey;
    }

    const vaultEnvelope = encryptEnvelopeWithKey(records, nextKey, nextSalt);
    if (nextKey !== session.vaultKey) {
      nextKey.fill(0);
    }

    writeDiskVault({
      version: 1,
      authHash: nextAuthHash,
      vaultEnvelope,
    });

    res.json({ records, source });
  });

  // 6. Logout / Lock Session
  app.post('/api/owner-vault/logout', requireAuth, (req, res) => {
    const session = (req as Request & { ownerSession: ActiveSession }).ownerSession;
    revokedTokens.set(session.jti, session.exp);
    session.vaultKey.fill(0);
    activeSessions.delete(session.jti);
    res.json({ ok: true });
  });

  // Block unknown /api/* requests cleanly before frontend routing
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LAST SANCTUARY: REBIRTH server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
