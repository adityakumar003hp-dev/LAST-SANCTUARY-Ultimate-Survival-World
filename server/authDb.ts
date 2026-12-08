import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const POLICY_VERSION = '2026-12-08';

export interface PolicySummaryDocument {
  version: string;
  effectiveDate: string;
  sections: Array<{
    id: string;
    title: string;
    points: string[];
  }>;
}

export const CURRENT_POLICY_DOCUMENT: PolicySummaryDocument = {
  version: POLICY_VERSION,
  effectiveDate: '2026-12-08',
  sections: [
    {
      id: 'collected',
      title: '1. Information Collected',
      points: [
        'Registered Account Identity: immutable Survivor ID (SRV-...), unique username, policy acceptance version and timestamp, and salted cryptographic verifiers.',
        'Survivor Profile & Gameplay Telemetry: chosen avatar, survivor level, XP, combat and foraging statistics, story progression, companions, inventory, vehicles, achievements, and client preferences.',
        'Save Slots: named survival world checkpoints including player coordinates, structures, Aurelion/Nexus/ORION-9 state, electricity and water telemetry, and environmental events.',
      ],
    },
    {
      id: 'usage',
      title: '2. Account Information Usage',
      points: [
        'Account records (immutable Survivor ID, email address, and unique username) are used exclusively to authenticate sessions, isolate per-player profiles and save slots, support password recovery, and synchronize progression across reloads.',
        'Guest sessions operate under isolated temporary identifiers (GUEST_...) and do not write into permanent registered-player accounts unless explicitly upgraded by you.',
      ],
    },
    {
      id: 'storage',
      title: '3. Save Data Storage & Ownership',
      points: [
        'All persistent accounts, active sessions, survivor profiles, achievements, and survival save slots are stored in the server SQLite database with strict per-user ownership validation.',
        'Scoped client checkpoints act solely as offline resilience mirrors for the currently active Survivor ID.',
      ],
    },
    {
      id: 'security',
      title: '4. Cryptographic Security Practices',
      points: [
        'Passwords and 256-digit account credentials are never stored in plaintext; the server stores only per-user salted scrypt hashes and verifies credentials using constant-time comparison.',
        'The 256-digit decimal credential carries ~850 bits of CSPRNG entropy as a bearer recovery secret, shown once at creation or deliberate rotation (it is not an encryption key for your data).',
        'Sessions use cryptographically random tokens stored only as SHA-256 token hashes in SQLite and delivered via HttpOnly cookies (never stored in localStorage).',
      ],
    },
    {
      id: 'retention',
      title: '5. Data Retention, Policy Updates & Account Deletion',
      points: [
        'Permanent account data remains active until you delete your account or revoke sessions. Material changes to this policy increment the policy version and require renewed acceptance before continuing.',
        'Deleting your account from Account Security permanently removes your user record, active sessions, profile, policy logs, and all saved worlds after reauthentication.',
      ],
    },
  ],
};

export interface ScryptSecretHash {
  saltHex: string;
  hashHex: string;
}

export interface DbUserRow {
  user_id: string;
  username: string;
  email: string | null;
  account_key_salt: string;
  account_key_hash: string;
  account_key_lookup: string;
  password_salt: string;
  password_hash: string;
  created_at: string;
  account_status: string;
  session_version: number;
  credential_version: number;
  credential_rotated_at: string | null;
  backup_confirmed_at: string | null;
  policy_version: string | null;
  policy_accepted_at: string | null;
  is_guest: number;
}

export interface CredentialHistorySummary {
  historyId: string;
  credentialVersion: number;
  eventType: 'issued' | 'rotated' | 'revoked';
  fingerprintPrefix: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface DbAchievementRow {
  achievementId: string;
  unlockedAt: string;
  progressValue: number;
}

export interface DbSessionRow {
  session_id: string;
  user_id: string;
  token_hash: string;
  session_version: number;
  is_guest: number;
  device_label: string;
  created_at: number;
  last_seen_at: number;
  expires_at: number;
  revoked_at: number | null;
}

export interface SurvivorProfilePayload {
  userId: string;
  username: string;
  isGuest: boolean;
  avatar: string;
  designation: string;
  bio: string;
  faction: string;
  originRegion: string;
  level: number;
  xp: number;
  xpToNextLevel: number;
  statistics: {
    survivalDays: number;
    highestDay: number;
    totalPlaytimeSeconds: number;
    missionsCompleted: number;
    zombiesDefeated: number;
    headshots: number;
    bossesDefeated: number;
    stealthKills: number;
    hordesSurvived: number;
    structuresBuilt: number;
    resourcesHarvested: number;
    speciesLogged: number;
    survivorsRescued: number;
    savesCreated: number;
    currentLocation: string;
    health: number;
    stamina: number;
    hunger: number;
    thirst: number;
    temperature: number;
    infection: number;
  };
  survivalProgression: {
    skills: { strength: number; endurance: number; engineering: number; survival: number };
    perkUnlocks: string[];
    rebirthCount: number;
    activeGameMode: string;
    activeDifficulty: string;
    basePowerKw: number;
    waterReservePct: number;
    aurelionFloor: string;
  };
  storyProgress: {
    campaignDay: number;
    missionNumber: number;
    missionTitle: string;
    progressPercent: number;
    isFreeExploration: boolean;
    storyDecisions: Array<{ id: string; title: string; choice: string; day: number }>;
    unlockedFacilities: string[];
  };
  inventorySnapshot: {
    equippedArmor: string;
    equippedMask: string;
    hotbar: Array<{ id: string; name: string; count: number }>;
    backpack: Array<{ id: string; name: string; count: number }>;
    resourcesSummary: { wood: number; stone: number; metalScrap: number; cleanWater: number; fuel: number };
  };
  vehiclesSnapshot: {
    activeVehicle: string | null;
    garageVehicles: Array<{ id: string; name: string; status: string; integrity: number; fuel: number }>;
    activeRailwayTicket: string | null;
    railwayStationsVisited: string[];
  };
  achievementsUnlocked: Array<{ id: string; unlockedAt: string }>;
  friends: Array<{
    id: string;
    name: string;
    role: string;
    bondLevel: number;
    status: string;
    location: string;
  }>;
  settings: {
    masterVolume: number;
    sfxVolume: number;
    musicVolume: number;
    mouseSensitivity: number;
    fieldOfView: number;
    showCoordinates: boolean;
    graphicsQuality: string;
    lowHeatSaver: boolean;
  };
  updatedAt: string;
}

const DEFAULT_FRIENDS: SurvivorProfilePayload['friends'] = [
  { id: 'comp_elena', name: 'Dr. Elena Rostova', role: 'Chief Medical & Pathologist', bondLevel: 3, status: 'Aurelion Clinic F2', location: 'The Aurelion' },
  { id: 'comp_marcus', name: 'Marcus Mercer', role: 'Tactical Security Lead', bondLevel: 3, status: 'Nexus Command', location: 'The Nexus' },
  { id: 'comp_hana', name: 'Hana Sato', role: 'Rail & Grid Engineer', bondLevel: 2, status: 'Central Mega-Station', location: 'Platform 01' },
  { id: 'comp_vikram', name: 'Vikram Verma', role: 'Field Recon & Telemetry', bondLevel: 2, status: 'Perimeter Watchtower', location: 'North Ridge' },
];

export function createDefaultSurvivorProfile(
  userId: string,
  username: string,
  isGuest: boolean
): SurvivorProfilePayload {
  return {
    userId,
    username,
    isGuest,
    avatar: 'aurelion_crest',
    designation: isGuest ? 'Transient Field Scout' : 'Sanctuary Vanguard',
    bio: isGuest
      ? 'Temporary exploration session. Upgrade to a registered Survivor account to preserve permanent progression.'
      : 'Authorized Sanctuary survivor synchronized across The Aurelion, The Nexus, and ORION-9.',
    faction: 'Oakridge & Aurelion Coalition',
    originRegion: 'Oakridge Valley Sector',
    level: 1,
    xp: 0,
    xpToNextLevel: 100,
    statistics: {
      survivalDays: 1,
      highestDay: 1,
      totalPlaytimeSeconds: 0,
      missionsCompleted: 0,
      zombiesDefeated: 0,
      headshots: 0,
      bossesDefeated: 0,
      stealthKills: 0,
      hordesSurvived: 0,
      structuresBuilt: 0,
      resourcesHarvested: 0,
      speciesLogged: 0,
      survivorsRescued: 0,
      savesCreated: 0,
      currentLocation: 'Oakridge Valley · (0, 0)',
      health: 100,
      stamina: 100,
      hunger: 85,
      thirst: 90,
      temperature: 24,
      infection: 0,
    },
    survivalProgression: {
      skills: { strength: 1, endurance: 1, engineering: 1, survival: 1 },
      perkUnlocks: [],
      rebirthCount: 0,
      activeGameMode: 'story',
      activeDifficulty: 'standard',
      basePowerKw: 100,
      waterReservePct: 100,
      aurelionFloor: 'F1 Courtyard',
    },
    storyProgress: {
      campaignDay: 1,
      missionNumber: 1,
      missionTitle: 'Day 01 · Awakening at the Perimeter',
      progressPercent: 0,
      isFreeExploration: false,
      storyDecisions: [],
      unlockedFacilities: ['Aurelion Ground Deck'],
    },
    inventorySnapshot: {
      equippedArmor: 'Standard Field Jacket',
      equippedMask: 'None',
      hotbar: [
        { id: 'stone_axe', name: 'Field Axe', count: 1 },
        { id: 'stone_pickaxe', name: 'Mining Pickaxe', count: 1 },
        { id: 'builder_hammer', name: 'Builder Hammer', count: 1 },
      ],
      backpack: [
        { id: 'canned_beans', name: 'Canned Rations', count: 2 },
        { id: 'clean_water', name: 'Clean Water', count: 2 },
        { id: 'bandage', name: 'Field Bandage', count: 2 },
      ],
      resourcesSummary: { wood: 0, stone: 0, metalScrap: 0, cleanWater: 2, fuel: 0 },
    },
    vehiclesSnapshot: {
      activeVehicle: null,
      garageVehicles: [
        { id: 'orion_alpha', name: 'ORION-9 Recovery Truck 01', status: 'Field Assigned', integrity: 100, fuel: 100 },
        { id: 'aurelion_suv', name: 'Sanctuary Tactical SUV', status: 'Compound Garage', integrity: 100, fuel: 95 },
      ],
      activeRailwayTicket: null,
      railwayStationsVisited: ['Central Mega-Station'],
    },
    achievementsUnlocked: [],
    friends: [...DEFAULT_FRIENDS],
    settings: {
      masterVolume: 0.7,
      sfxVolume: 0.8,
      musicVolume: 0.4,
      mouseSensitivity: 1.0,
      fieldOfView: 70,
      showCoordinates: true,
      graphicsQuality: 'balanced',
      lowHeatSaver: true,
    },
    updatedAt: new Date().toISOString(),
  };
}

export interface ServerCryptoSecrets {
  sessionSigningKey: Buffer;
  keyLookupPepper: Buffer;
}

export function loadOrInitServerSecrets(dataDir: string): ServerCryptoSecrets {
  const envSession = process.env.SESSION_SECRET?.trim();
  const envPepper = process.env.ACCOUNT_KEY_PEPPER?.trim();

  if (envSession && envPepper) {
    return {
      sessionSigningKey: crypto.createHash('sha256').update(envSession).digest(),
      keyLookupPepper: crypto.createHash('sha256').update(envPepper).digest(),
    };
  }

  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const secretPath = path.resolve(dataDir, '.server-crypto.json');
  let sessionHex = '';
  let pepperHex = '';

  try {
    if (fs.existsSync(secretPath)) {
      const parsed = JSON.parse(fs.readFileSync(secretPath, 'utf8')) as {
        sessionSigningKeyHex?: string;
        keyLookupPepperHex?: string;
      };
      if (
        typeof parsed.sessionSigningKeyHex === 'string' &&
        parsed.sessionSigningKeyHex.length === 64 &&
        typeof parsed.keyLookupPepperHex === 'string' &&
        parsed.keyLookupPepperHex.length === 64
      ) {
        sessionHex = parsed.sessionSigningKeyHex;
        pepperHex = parsed.keyLookupPepperHex;
      }
    }
  } catch {
    // Re-generate below if corrupt
  }

  if (!sessionHex || !pepperHex) {
    sessionHex = crypto.randomBytes(32).toString('hex');
    pepperHex = crypto.randomBytes(32).toString('hex');
    const tmpPath = path.resolve(dataDir, `.server-crypto.${crypto.randomBytes(4).toString('hex')}.tmp`);
    fs.writeFileSync(
      tmpPath,
      JSON.stringify({ sessionSigningKeyHex: sessionHex, keyLookupPepperHex: pepperHex }),
      { mode: 0o600 }
    );
    fs.renameSync(tmpPath, secretPath);
  }

  return {
    sessionSigningKey: envSession
      ? crypto.createHash('sha256').update(envSession).digest()
      : Buffer.from(sessionHex, 'hex'),
    keyLookupPepper: envPepper
      ? crypto.createHash('sha256').update(envPepper).digest()
      : Buffer.from(pepperHex, 'hex'),
  };
}

/**
 * Generates an exact 256-decimal-digit high-entropy bearer credential using Node.js CSPRNG.
 * Zero Math.random(), zero modulo bias, never stored in plaintext.
 */
export function generate256DigitAccountKey(): string {
  const out: string[] = [];
  for (let i = 0; i < 256; i++) {
    out.push(crypto.randomInt(0, 10).toString());
  }
  return out.join('');
}

export function isValid256DigitAccountKey(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{256}$/.test(value);
}

export function hashSecretScrypt(secret: string): ScryptSecretHash {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashBuf = crypto.scryptSync(secret, saltHex, 64, { N: 16384, r: 8, p: 1 });
  return {
    saltHex,
    hashHex: hashBuf.toString('hex'),
  };
}

export function verifySecretScrypt(secret: string, saltHex: string, hashHex: string): boolean {
  if (!secret || !saltHex || !hashHex) return false;
  try {
    const candidate = crypto.scryptSync(secret, saltHex, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(hashHex, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

export function computeKeyLookupDigest(accountKey: string, pepper: Buffer): string {
  return crypto.createHmac('sha256', pepper).update(accountKey).digest('hex');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateRawSessionToken(): string {
  return `lsr_tok_${crypto.randomBytes(32).toString('base64url')}`;
}

export function generateSurvivorId(): string {
  return `SRV-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

export function generateGuestUserId(): string {
  return `GUEST_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function computeMaskedSecurityToken(sessionId: string, isGuest: boolean): string {
  const digest = crypto.createHash('sha256').update(sessionId).digest('base64url').replace(/[^A-Za-z0-9]/g, '');
  const prefix = isGuest ? 'g_' : 's_';
  const head = digest.slice(0, 4);
  const tail = digest.slice(-5);
  return `${prefix}${head}...${tail}`;
}

export class AuthDatabase {
  public readonly db: DatabaseSync;
  public readonly pepper: Buffer;

  constructor(dbPath: string, pepper: Buffer) {
    const dir = path.dirname(dbPath);
    if (dbPath !== ':memory:') {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    this.db = new DatabaseSync(dbPath);
    this.pepper = pepper;
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        email TEXT DEFAULT NULL,
        account_key_salt TEXT NOT NULL,
        account_key_hash TEXT NOT NULL,
        account_key_lookup TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        account_status TEXT NOT NULL DEFAULT 'active',
        session_version INTEGER NOT NULL DEFAULT 1,
        credential_version INTEGER NOT NULL DEFAULT 1,
        credential_rotated_at TEXT DEFAULT NULL,
        backup_confirmed_at TEXT DEFAULT NULL,
        policy_version TEXT DEFAULT NULL,
        policy_accepted_at TEXT DEFAULT NULL,
        is_guest INTEGER NOT NULL DEFAULT 0
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_nocase
        ON users (LOWER(username));

      CREATE INDEX IF NOT EXISTS idx_users_key_lookup
        ON users (account_key_lookup);

      CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        session_version INTEGER NOT NULL,
        is_guest INTEGER NOT NULL DEFAULT 0,
        device_label TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER DEFAULT NULL,
        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id
        ON sessions (user_id);

      CREATE TABLE IF NOT EXISTS policy_acceptances (
        acceptance_id TEXT PRIMARY KEY,
        user_id TEXT DEFAULT NULL,
        policy_token_hash TEXT DEFAULT NULL,
        policy_version TEXT NOT NULL,
        accepted_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS account_credential_history (
        history_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        credential_version INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        key_salt TEXT NOT NULL,
        key_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        revoked_at TEXT DEFAULT NULL,
        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_cred_history_user
        ON account_credential_history (user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS survivor_profiles (
        user_id TEXT PRIMARY KEY,
        survivor_profile_json TEXT NOT NULL,
        avatar TEXT NOT NULL,
        level INTEGER NOT NULL DEFAULT 1,
        xp INTEGER NOT NULL DEFAULT 0,
        statistics_json TEXT NOT NULL,
        achievements_json TEXT NOT NULL,
        settings_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS achievements (
        user_id TEXT NOT NULL,
        achievement_id TEXT NOT NULL,
        unlocked_at TEXT NOT NULL,
        progress_value REAL NOT NULL DEFAULT 1,
        PRIMARY KEY (user_id, achievement_id),
        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS survival_saves (
        save_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        save_name TEXT NOT NULL,
        survival_day INTEGER NOT NULL DEFAULT 1,
        story_progression_json TEXT NOT NULL,
        world_state_json TEXT NOT NULL,
        save_timestamp INTEGER NOT NULL,
        is_temporary INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, save_id),
        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_saves_user_ts
        ON survival_saves (user_id, save_timestamp DESC);
    `);

    // Safe forward schema migration for pre-existing SQLite databases
    const cols = this.db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('email')) {
      this.db.exec('ALTER TABLE users ADD COLUMN email TEXT DEFAULT NULL;');
    }
    if (!colNames.has('credential_version')) {
      this.db.exec('ALTER TABLE users ADD COLUMN credential_version INTEGER NOT NULL DEFAULT 1;');
    }
    if (!colNames.has('credential_rotated_at')) {
      this.db.exec('ALTER TABLE users ADD COLUMN credential_rotated_at TEXT DEFAULT NULL;');
    }
    if (!colNames.has('backup_confirmed_at')) {
      this.db.exec('ALTER TABLE users ADD COLUMN backup_confirmed_at TEXT DEFAULT NULL;');
    }

    this.db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_nocase
        ON users (LOWER(email)) WHERE email IS NOT NULL;
    `);
  }

  public getUserById(userId: string): DbUserRow | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
      .get(userId) as DbUserRow | undefined;
    return row ?? null;
  }

  public getUserByUsername(username: string): DbUserRow | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1')
      .get(username) as DbUserRow | undefined;
    return row ?? null;
  }

  public getUserByEmail(email: string): DbUserRow | null {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    const row = this.db
      .prepare('SELECT * FROM users WHERE email IS NOT NULL AND LOWER(email) = LOWER(?) LIMIT 1')
      .get(normalized) as DbUserRow | undefined;
    return row ?? null;
  }

  public getUserByEmailOrUsername(identifier: string): DbUserRow | null {
    const cleaned = identifier.trim();
    if (!cleaned) return null;
    const row = this.db
      .prepare(
        'SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR (email IS NOT NULL AND LOWER(email) = LOWER(?)) LIMIT 1'
      )
      .get(cleaned, cleaned) as DbUserRow | undefined;
    return row ?? null;
  }

  public getUserByAccountKey(accountKey: string): DbUserRow | null {
    if (!isValid256DigitAccountKey(accountKey)) return null;
    const lookup = computeKeyLookupDigest(accountKey, this.pepper);
    const candidates = this.db
      .prepare("SELECT * FROM users WHERE account_key_lookup = ? AND account_status = 'active'")
      .all(lookup) as unknown as DbUserRow[];
    for (const user of candidates) {
      if (verifySecretScrypt(accountKey, user.account_key_salt, user.account_key_hash)) {
        return user;
      }
    }
    return null;
  }

  public createRegisteredUser(params: {
    username: string;
    email?: string | null;
    password: string;
    policyVersion: string;
    policyAcceptedAt: string;
  }): { user: DbUserRow; accountKeyOnce: string; profile: SurvivorProfilePayload } {
    const userId = generateSurvivorId();
    const accountKeyOnce = generate256DigitAccountKey();
    const keyHash = hashSecretScrypt(accountKeyOnce);
    const keyLookup = computeKeyLookupDigest(accountKeyOnce, this.pepper);
    const passHash = hashSecretScrypt(params.password);
    const nowIso = new Date().toISOString();
    const emailNormalized = params.email ? params.email.trim().toLowerCase() : null;
    const profile = createDefaultSurvivorProfile(userId, params.username, false);

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO users (
            user_id, username, email, account_key_salt, account_key_hash, account_key_lookup,
            password_salt, password_hash, created_at, account_status, session_version,
            credential_version, credential_rotated_at, backup_confirmed_at,
            policy_version, policy_accepted_at, is_guest
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, 1, NULL, NULL, ?, ?, 0)`
        )
        .run(
          userId,
          params.username,
          emailNormalized,
          keyHash.saltHex,
          keyHash.hashHex,
          keyLookup,
          passHash.saltHex,
          passHash.hashHex,
          nowIso,
          params.policyVersion,
          params.policyAcceptedAt
        );

      this.db
        .prepare(
          `INSERT INTO account_credential_history (
            history_id, user_id, credential_version, event_type, key_salt, key_hash, created_at, revoked_at
          ) VALUES (?, ?, 1, 'issued', ?, ?, ?, NULL)`
        )
        .run(`cred_${crypto.randomBytes(8).toString('hex')}`, userId, keyHash.saltHex, keyHash.hashHex, nowIso);

      this.saveProfileInternal(profile);

      this.db
        .prepare(
          'INSERT INTO policy_acceptances (acceptance_id, user_id, policy_token_hash, policy_version, accepted_at) VALUES (?, ?, NULL, ?, ?)'
        )
        .run(`pol_${crypto.randomBytes(10).toString('hex')}`, userId, params.policyVersion, params.policyAcceptedAt);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    const user = this.getUserById(userId)!;
    return { user, accountKeyOnce, profile };
  }

  public createGuestUser(params: {
    policyVersion: string | null;
    policyAcceptedAt: string | null;
  }): { user: DbUserRow; profile: SurvivorProfilePayload } {
    const userId = generateGuestUserId();
    const username = userId;
    const dummySecret = crypto.randomBytes(32).toString('hex');
    const keyHash = hashSecretScrypt(dummySecret);
    const passHash = hashSecretScrypt(dummySecret);
    const nowIso = new Date().toISOString();
    const profile = createDefaultSurvivorProfile(userId, username, true);

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO users (
            user_id, username, email, account_key_salt, account_key_hash, account_key_lookup,
            password_salt, password_hash, created_at, account_status, session_version,
            credential_version, credential_rotated_at, backup_confirmed_at,
            policy_version, policy_accepted_at, is_guest
          ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, 'active', 1, 1, NULL, NULL, ?, ?, 1)`
        )
        .run(
          userId,
          username,
          keyHash.saltHex,
          keyHash.hashHex,
          crypto.randomBytes(32).toString('hex'),
          passHash.saltHex,
          passHash.hashHex,
          nowIso,
          params.policyVersion,
          params.policyAcceptedAt
        );

      this.saveProfileInternal(profile);
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return { user: this.getUserById(userId)!, profile };
  }

  public upgradeGuestToRegistered(params: {
    guestUserId: string;
    username: string;
    email?: string | null;
    password: string;
    transferGuestSaves: boolean;
    policyVersion: string;
    policyAcceptedAt: string;
  }): { user: DbUserRow; accountKeyOnce: string; profile: SurvivorProfilePayload } {
    const existingGuest = this.getUserById(params.guestUserId);
    if (!existingGuest || existingGuest.is_guest !== 1) {
      throw new Error('Active guest account not found.');
    }

    const { user, accountKeyOnce, profile: freshProfile } = this.createRegisteredUser({
      username: params.username,
      email: params.email ?? null,
      password: params.password,
      policyVersion: params.policyVersion,
      policyAcceptedAt: params.policyAcceptedAt,
    });

    if (params.transferGuestSaves) {
      const guestProfile = this.getProfile(params.guestUserId);
      if (guestProfile) {
        const merged: SurvivorProfilePayload = {
          ...guestProfile,
          userId: user.user_id,
          username: user.username,
          isGuest: false,
          designation: 'Sanctuary Vanguard',
          bio: 'Upgraded from Guest Reconnaissance to registered Sanctuary Survivor.',
          updatedAt: new Date().toISOString(),
        };
        this.saveProfile(merged);
      }

      const guestSaves = this.db
        .prepare('SELECT * FROM survival_saves WHERE user_id = ?')
        .all(params.guestUserId) as Array<{
        save_id: string;
        save_name: string;
        survival_day: number;
        story_progression_json: string;
        world_state_json: string;
        save_timestamp: number;
      }>;

      const insertSave = this.db.prepare(
        `INSERT OR REPLACE INTO survival_saves (
          save_id, user_id, save_name, survival_day, story_progression_json, world_state_json, save_timestamp, is_temporary
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
      );

      for (const s of guestSaves) {
        insertSave.run(
          s.save_id,
          user.user_id,
          s.save_name.replace(/^\[TEMP\]\s*/i, ''),
          s.survival_day,
          s.story_progression_json,
          s.world_state_json,
          s.save_timestamp
        );
      }
    }

    // Revoke & clean up the temporary guest account after explicit upgrade
    this.deleteUserAndAllData(params.guestUserId);

    const finalProfile = this.getProfile(user.user_id) ?? freshProfile;
    return { user, accountKeyOnce, profile: finalProfile };
  }

  public createSession(params: {
    userId: string;
    sessionVersion: number;
    isGuest: boolean;
    deviceLabel: string;
    ttlMs: number;
  }): { rawToken: string; session: DbSessionRow } {
    const rawToken = generateRawSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const sessionId = `ses_${crypto.randomBytes(12).toString('hex')}`;
    const now = Date.now();
    const expiresAt = now + params.ttlMs;

    this.db
      .prepare(
        `INSERT INTO sessions (
          session_id, user_id, token_hash, session_version, is_guest, device_label,
          created_at, last_seen_at, expires_at, revoked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
      )
      .run(
        sessionId,
        params.userId,
        tokenHash,
        params.sessionVersion,
        params.isGuest ? 1 : 0,
        params.deviceLabel.slice(0, 120),
        now,
        now,
        expiresAt
      );

    const session = this.db
      .prepare('SELECT * FROM sessions WHERE session_id = ? LIMIT 1')
      .get(sessionId) as unknown as DbSessionRow;

    return { rawToken, session };
  }

  public verifySessionToken(rawToken: string): { user: DbUserRow; session: DbSessionRow } | null {
    if (!rawToken || !rawToken.startsWith('lsr_tok_')) return null;
    const tokenHash = hashSessionToken(rawToken);
    const session = this.db
      .prepare('SELECT * FROM sessions WHERE token_hash = ? LIMIT 1')
      .get(tokenHash) as DbSessionRow | undefined;

    if (!session) return null;
    const now = Date.now();
    if (session.revoked_at !== null || session.expires_at <= now) return null;

    const user = this.getUserById(session.user_id);
    if (!user || user.account_status !== 'active') return null;
    if (session.session_version !== user.session_version) return null;

    // Touch last_seen_at throttled (> 30s) to avoid heavy DB writes
    if (now - session.last_seen_at > 30_000) {
      this.db
        .prepare('UPDATE sessions SET last_seen_at = ? WHERE session_id = ?')
        .run(now, session.session_id);
    }

    return { user, session };
  }

  public rotateSession(oldSessionId: string, deviceLabel: string, ttlMs: number): { rawToken: string; session: DbSessionRow } | null {
    const oldSession = this.db
      .prepare('SELECT * FROM sessions WHERE session_id = ? AND revoked_at IS NULL LIMIT 1')
      .get(oldSessionId) as DbSessionRow | undefined;
    if (!oldSession) return null;
    const user = this.getUserById(oldSession.user_id);
    if (!user || user.account_status !== 'active') return null;

    const now = Date.now();
    this.db.prepare('UPDATE sessions SET revoked_at = ? WHERE session_id = ?').run(now, oldSessionId);
    return this.createSession({
      userId: user.user_id,
      sessionVersion: user.session_version,
      isGuest: user.is_guest === 1,
      deviceLabel,
      ttlMs,
    });
  }

  public revokeSessionById(sessionId: string, ownerUserId: string): boolean {
    const info = this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE session_id = ? AND user_id = ? AND revoked_at IS NULL')
      .run(Date.now(), sessionId, ownerUserId);
    return info.changes > 0;
  }

  public revokeAllUserSessions(userId: string): number {
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare('UPDATE users SET session_version = session_version + 1 WHERE user_id = ?')
        .run(userId);
      const res = this.db
        .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
        .run(now, userId);
      this.db.exec('COMMIT;');
      return Number(res.changes || 0);
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  public listActiveSessionsForUser(userId: string, currentSessionId: string): Array<{
    sessionId: string;
    deviceLabel: string;
    createdAt: number;
    lastSeenAt: number;
    expiresAt: number;
    isCurrent: boolean;
  }> {
    const now = Date.now();
    const rows = this.db
      .prepare(
        `SELECT s.session_id, s.device_label, s.created_at, s.last_seen_at, s.expires_at
         FROM sessions s
         INNER JOIN users u ON u.user_id = s.user_id
         WHERE s.user_id = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND s.session_version = u.session_version
         ORDER BY s.last_seen_at DESC`
      )
      .all(userId, now) as Array<{
      session_id: string;
      device_label: string;
      created_at: number;
      last_seen_at: number;
      expires_at: number;
    }>;

    return rows.map((r) => ({
      sessionId: r.session_id,
      deviceLabel: r.device_label,
      createdAt: r.created_at,
      lastSeenAt: r.last_seen_at,
      expiresAt: r.expires_at,
      isCurrent: r.session_id === currentSessionId,
    }));
  }

  public rotateAccountKey(userId: string): { accountKeyOnce: string; credentialVersion: number; rotatedAt: string } {
    const nextKey = generate256DigitAccountKey();
    const keyHash = hashSecretScrypt(nextKey);
    const keyLookup = computeKeyLookupDigest(nextKey, this.pepper);
    const nowIso = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `UPDATE users
           SET account_key_salt = ?, account_key_hash = ?, account_key_lookup = ?,
               credential_version = credential_version + 1,
               credential_rotated_at = ?,
               backup_confirmed_at = NULL
           WHERE user_id = ?`
        )
        .run(keyHash.saltHex, keyHash.hashHex, keyLookup, nowIso, userId);

      const updated = this.getUserById(userId)!;
      this.db
        .prepare(
          "UPDATE account_credential_history SET event_type = 'revoked', revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL"
        )
        .run(nowIso, userId);

      this.db
        .prepare(
          `INSERT INTO account_credential_history (
            history_id, user_id, credential_version, event_type, key_salt, key_hash, created_at, revoked_at
          ) VALUES (?, ?, ?, 'rotated', ?, ?, ?, NULL)`
        )
        .run(
          `cred_${crypto.randomBytes(8).toString('hex')}`,
          userId,
          updated.credential_version,
          keyHash.saltHex,
          keyHash.hashHex,
          nowIso
        );

      this.db.exec('COMMIT;');
      return { accountKeyOnce: nextKey, credentialVersion: updated.credential_version, rotatedAt: nowIso };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  public confirmCredentialBackup(userId: string): string {
    const nowIso = new Date().toISOString();
    this.db
      .prepare('UPDATE users SET backup_confirmed_at = ? WHERE user_id = ?')
      .run(nowIso, userId);
    return nowIso;
  }

  public listCredentialHistoryForUser(userId: string): CredentialHistorySummary[] {
    const rows = this.db
      .prepare(
        `SELECT history_id, credential_version, event_type, key_salt, created_at, revoked_at
         FROM account_credential_history
         WHERE user_id = ?
         ORDER BY credential_version DESC, created_at DESC
         LIMIT 25`
      )
      .all(userId) as Array<{
      history_id: string;
      credential_version: number;
      event_type: 'issued' | 'rotated' | 'revoked';
      key_salt: string;
      created_at: string;
      revoked_at: string | null;
    }>;

    return rows.map((r) => ({
      historyId: r.history_id,
      credentialVersion: r.credential_version,
      eventType: r.event_type,
      fingerprintPrefix: r.key_salt.slice(0, 8),
      createdAt: r.created_at,
      revokedAt: r.revoked_at,
    }));
  }

  public updatePasswordAndRevokeOtherSessions(userId: string, newPassword: string): void {
    const passHash = hashSecretScrypt(newPassword);
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          'UPDATE users SET password_salt = ?, password_hash = ?, session_version = session_version + 1 WHERE user_id = ?'
        )
        .run(passHash.saltHex, passHash.hashHex, userId);
      this.db
        .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
        .run(now, userId);
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  public recordPolicyAcceptanceForUser(userId: string, version: string, acceptedAtIso: string): void {
    this.db
      .prepare('UPDATE users SET policy_version = ?, policy_accepted_at = ? WHERE user_id = ?')
      .run(version, acceptedAtIso, userId);
    this.db
      .prepare(
        'INSERT INTO policy_acceptances (acceptance_id, user_id, policy_token_hash, policy_version, accepted_at) VALUES (?, ?, NULL, ?, ?)'
      )
      .run(`pol_${crypto.randomBytes(10).toString('hex')}`, userId, version, acceptedAtIso);
  }

  public recordAnonymousPolicyAcceptance(policyTokenHash: string, version: string, acceptedAtIso: string): void {
    this.db
      .prepare(
        'INSERT INTO policy_acceptances (acceptance_id, user_id, policy_token_hash, policy_version, accepted_at) VALUES (?, NULL, ?, ?, ?)'
      )
      .run(`pol_${crypto.randomBytes(10).toString('hex')}`, policyTokenHash, version, acceptedAtIso);
  }

  private saveProfileInternal(profile: SurvivorProfilePayload): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO survivor_profiles (
          user_id, survivor_profile_json, avatar, level, xp, statistics_json, achievements_json, settings_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        profile.userId,
        JSON.stringify(profile),
        profile.avatar,
        profile.level,
        profile.xp,
        JSON.stringify(profile.statistics),
        JSON.stringify(profile.achievementsUnlocked),
        JSON.stringify(profile.settings),
        profile.updatedAt
      );

    if (Array.isArray(profile.achievementsUnlocked)) {
      const insertAch = this.db.prepare(
        'INSERT OR IGNORE INTO achievements (user_id, achievement_id, unlocked_at, progress_value) VALUES (?, ?, ?, 1)'
      );
      for (const ach of profile.achievementsUnlocked) {
        if (ach && typeof ach.id === 'string' && typeof ach.unlockedAt === 'string') {
          insertAch.run(profile.userId, ach.id, ach.unlockedAt);
        }
      }
    }
  }

  public listAchievementsForUser(userId: string): DbAchievementRow[] {
    const rows = this.db
      .prepare('SELECT achievement_id, unlocked_at, progress_value FROM achievements WHERE user_id = ? ORDER BY unlocked_at ASC')
      .all(userId) as Array<{ achievement_id: string; unlocked_at: string; progress_value: number }>;
    return rows.map((r) => ({
      achievementId: r.achievement_id,
      unlockedAt: r.unlocked_at,
      progressValue: r.progress_value,
    }));
  }

  public getProfile(userId: string): SurvivorProfilePayload | null {
    const row = this.db
      .prepare('SELECT survivor_profile_json FROM survivor_profiles WHERE user_id = ? LIMIT 1')
      .get(userId) as { survivor_profile_json: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.survivor_profile_json) as SurvivorProfilePayload;
    } catch {
      return null;
    }
  }

  public saveProfile(profile: SurvivorProfilePayload): void {
    profile.updatedAt = new Date().toISOString();
    this.saveProfileInternal(profile);
  }

  public listSaveSlotsForUser(userId: string): Array<{
    saveId: string;
    saveName: string;
    survivalDay: number;
    storyProgression: Record<string, unknown>;
    saveTimestamp: number;
    isTemporary: boolean;
    metadata: Record<string, unknown>;
  }> {
    const rows = this.db
      .prepare(
        `SELECT save_id, save_name, survival_day, story_progression_json, world_state_json, save_timestamp, is_temporary
         FROM survival_saves
         WHERE user_id = ?
         ORDER BY save_timestamp DESC`
      )
      .all(userId) as Array<{
      save_id: string;
      save_name: string;
      survival_day: number;
      story_progression_json: string;
      world_state_json: string;
      save_timestamp: number;
      is_temporary: number;
    }>;

    return rows.map((r) => {
      let storyProgression: Record<string, unknown> = {};
      let metadata: Record<string, unknown> = {};
      try {
        storyProgression = JSON.parse(r.story_progression_json) as Record<string, unknown>;
      } catch {}
      try {
        const parsedWorld = JSON.parse(r.world_state_json) as { metadata?: Record<string, unknown> };
        if (parsedWorld?.metadata) metadata = parsedWorld.metadata;
      } catch {}
      return {
        saveId: r.save_id,
        saveName: r.save_name,
        survivalDay: r.survival_day,
        storyProgression,
        saveTimestamp: r.save_timestamp,
        isTemporary: r.is_temporary === 1,
        metadata,
      };
    });
  }

  public getSaveForUser(userId: string, saveId: string): {
    saveId: string;
    saveName: string;
    survivalDay: number;
    worldState: Record<string, unknown>;
    saveTimestamp: number;
    isTemporary: boolean;
  } | null {
    const row = this.db
      .prepare('SELECT * FROM survival_saves WHERE user_id = ? AND save_id = ? LIMIT 1')
      .get(userId, saveId) as
      | {
          save_id: string;
          user_id: string;
          save_name: string;
          survival_day: number;
          world_state_json: string;
          save_timestamp: number;
          is_temporary: number;
        }
      | undefined;
    if (!row) return null;
    try {
      return {
        saveId: row.save_id,
        saveName: row.save_name,
        survivalDay: row.survival_day,
        worldState: JSON.parse(row.world_state_json) as Record<string, unknown>,
        saveTimestamp: row.save_timestamp,
        isTemporary: row.is_temporary === 1,
      };
    } catch {
      return null;
    }
  }

  public upsertSaveForUser(params: {
    userId: string;
    saveId: string;
    saveName: string;
    survivalDay: number;
    storyProgression: Record<string, unknown>;
    worldState: Record<string, unknown>;
    saveTimestamp: number;
    isTemporary: boolean;
  }): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO survival_saves (
          save_id, user_id, save_name, survival_day, story_progression_json, world_state_json, save_timestamp, is_temporary
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.saveId,
        params.userId,
        params.saveName,
        params.survivalDay,
        JSON.stringify(params.storyProgression),
        JSON.stringify(params.worldState),
        params.saveTimestamp,
        params.isTemporary ? 1 : 0
      );
  }

  public renameSaveForUser(userId: string, saveId: string, newName: string): boolean {
    const existing = this.getSaveForUser(userId, saveId);
    if (!existing) return false;
    const world = existing.worldState;
    if (world.metadata && typeof world.metadata === 'object' && !Array.isArray(world.metadata)) {
      (world.metadata as Record<string, unknown>).name = newName;
    }
    const res = this.db
      .prepare('UPDATE survival_saves SET save_name = ?, world_state_json = ? WHERE user_id = ? AND save_id = ?')
      .run(newName, JSON.stringify(world), userId, saveId);
    return res.changes > 0;
  }

  public deleteSaveForUser(userId: string, saveId: string): boolean {
    const res = this.db
      .prepare('DELETE FROM survival_saves WHERE user_id = ? AND save_id = ?')
      .run(userId, saveId);
    return res.changes > 0;
  }

  public deleteUserAndAllData(userId: string): boolean {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare('DELETE FROM survival_saves WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM achievements WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM account_credential_history WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM survivor_profiles WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM policy_acceptances WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
      const res = this.db.prepare('DELETE FROM users WHERE user_id = ?').run(userId);
      this.db.exec('COMMIT;');
      return res.changes > 0;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  public close(): void {
    this.db.close();
  }
}
