export type OnboardingStage = 'startup' | 'privacy' | 'auth' | 'profile' | 'menu';

export interface AuthUser {
  userId: string;
  username: string;
  email: string | null;
  isGuest: boolean;
  createdAt: string;
  accountStatus: string;
  sessionVersion: number;
  credentialVersion: number;
  credentialRotatedAt: string | null;
  backupConfirmedAt: string | null;
  policyVersion: string | null;
  policyAcceptedAt: string | null;
  securityTokenMasked?: string;
}

export interface CredentialHistoryItem {
  historyId: string;
  credentialVersion: number;
  eventType: 'issued' | 'rotated' | 'revoked';
  fingerprintPrefix: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface DbAchievementItem {
  achievementId: string;
  unlockedAt: string;
  progressValue: number;
}

export interface ActiveSessionInfo {
  sessionId: string;
  deviceLabel: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  isCurrent: boolean;
}

export interface PolicyStatus {
  policyVersion: string;
  accepted: boolean;
  acceptedAt: string | null;
  requiresRenewal: boolean;
}

export interface PolicyDocument {
  version: string;
  effectiveDate: string;
  sections: Array<{
    id: string;
    title: string;
    points: string[];
  }>;
}

export interface CookieProtectionSummary {
  httpOnly: boolean;
  secureOverHttps: boolean;
  sameSite: string;
}

export interface SurvivorProfileData {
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

export interface AuthSessionSnapshot {
  authenticated: boolean;
  user: AuthUser | null;
  session: {
    sessionId: string;
    expiresAt: number;
    deviceLabel: string;
  } | null;
  activeSessions?: ActiveSessionInfo[];
  credentialHistory?: CredentialHistoryItem[];
  achievements?: DbAchievementItem[];
  profile: SurvivorProfileData | null;
  policy: PolicyStatus;
  cookieProtection: CookieProtectionSummary;
}
