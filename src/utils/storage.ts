import { FullGameSave, SaveSlotMetadata } from '../types/game';
import { DEFAULT_EARTH_ORIGIN } from '../engine/geo/EarthProjection';
import {
  deleteServerSaveSlot,
  getServerSaveSlot,
  listServerSaveSlots,
  renameServerSaveSlot,
  upsertServerSaveSlot,
} from './authClient';

const DB_BASE_NAME = 'LastSanctuaryRebirthDB';
const DB_VERSION = 1;
const STORE_SAVES = 'saves';
const STORE_METADATA = 'save_metadata';
export const CURRENT_SAVE_VERSION = 5;

export interface AccountStorageScope {
  userId: string;
  isGuest: boolean;
  isAuthenticated: boolean;
}

let activeAccountScope: AccountStorageScope = {
  userId: 'unauthenticated',
  isGuest: true,
  isAuthenticated: false,
};

export function setActiveAccountStorageScope(scope: AccountStorageScope): void {
  activeAccountScope = {
    userId: scope.userId || 'unauthenticated',
    isGuest: Boolean(scope.isGuest),
    isAuthenticated: Boolean(scope.isAuthenticated),
  };
}

export function getActiveAccountStorageScope(): AccountStorageScope {
  return activeAccountScope;
}

function getScopedDbName(): string {
  const safeId = activeAccountScope.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${DB_BASE_NAME}_${safeId}`;
}

function getPrimaryPrefix(): string {
  const safeId = activeAccountScope.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `lsr_u_${safeId}_save_`;
}

// Serialize writes per slot so an older checkpoint can never overtake a newer one.
const slotWriteQueues = new Map<string, Promise<void>>();

/** Wait until the newest queued checkpoint for a slot is committed before reading it. */
async function waitForSlotWrites(slotId: string): Promise<void> {
  const pending = slotWriteQueues.get(`${activeAccountScope.userId}:${slotId}`);
  if (pending) await pending.catch(() => undefined);
}

async function waitForAllSlotWrites(): Promise<void> {
  await Promise.all(Array.from(slotWriteQueues.values(), (pending) => pending.catch(() => undefined)));
}

const primaryKeyFor = (slotId: string) => `${getPrimaryPrefix()}${slotId}`;
const backupKeyFor = (slotId: string) => `${getPrimaryPrefix()}backup_${slotId}`;
const stagingKeyFor = (slotId: string) => `${getPrimaryPrefix()}staging_${slotId}`;

function isValidSave(value: unknown, slotId?: string): value is FullGameSave {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<FullGameSave>;
  return !!candidate.metadata && typeof candidate.metadata.id === 'string' &&
    (!slotId || candidate.metadata.id === slotId) &&
    Array.isArray(candidate.playerPosition) && candidate.playerPosition.length === 3 &&
    candidate.playerPosition.every(Number.isFinite) &&
    !!candidate.playerStats && typeof candidate.playerStats === 'object' &&
    Array.isArray(candidate.inventory);
}

function parseSave(raw: string | null, slotId: string): FullGameSave | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValidSave(parsed, slotId) ? migrateSaveData(parsed) : null;
  } catch {
    return null;
  }
}

export function migrateSaveData(raw: FullGameSave): FullGameSave {
  const earthOrigin = raw.earthOrigin
    ? {
        id: raw.earthOrigin.id || DEFAULT_EARTH_ORIGIN.id,
        name: raw.earthOrigin.name || DEFAULT_EARTH_ORIGIN.name,
        country: raw.earthOrigin.country || DEFAULT_EARTH_ORIGIN.country,
        continent: raw.earthOrigin.continent || DEFAULT_EARTH_ORIGIN.continent,
        lat: Number.isFinite(raw.earthOrigin.lat) ? raw.earthOrigin.lat : DEFAULT_EARTH_ORIGIN.lat,
        lon: Number.isFinite(raw.earthOrigin.lon) ? raw.earthOrigin.lon : DEFAULT_EARTH_ORIGIN.lon,
      }
    : { ...DEFAULT_EARTH_ORIGIN };

  const stats = {
    ...raw.playerStats,
    oxygen: raw.playerStats.oxygen ?? 100,
    maxOxygen: raw.playerStats.maxOxygen ?? 100,
    flashlightBattery: raw.playerStats.flashlightBattery ?? 100,
    radiationExposure: raw.playerStats.radiationExposure ?? 0,
    noiseLevel: raw.playerStats.noiseLevel ?? 6,
    latitude: raw.playerStats.latitude ?? earthOrigin.lat,
    longitude: raw.playerStats.longitude ?? earthOrigin.lon,
    countryName: raw.playerStats.countryName ?? earthOrigin.country,
    continentOrOcean: raw.playerStats.continentOrOcean ?? earthOrigin.continent,
  };

  const defaultWorldPhase: NonNullable<FullGameSave['mediaState']>['worldPhase'] =
    (raw.dayCount ?? 1) >= 5
      ? 'late_stage'
      : (raw.dayCount ?? 1) >= 3 || (raw.globalOutbreakState?.apocalypticSeverity && raw.globalOutbreakState.apocalypticSeverity > 0.15)
        ? 'outbreak'
        : (raw.dayCount ?? 1) === 2
          ? 'asteroid_approaching'
          : 'normal_world';

  const mediaState: FullGameSave['mediaState'] = raw.mediaState
    ? {
        ...raw.mediaState,
        version: raw.mediaState.version ?? 1,
        activeChannelId: raw.mediaState.activeChannelId || 'oakridge_news_24',
        activeRadioChannelId: raw.mediaState.activeRadioChannelId || 'oakridge_radio',
        worldPhase: (raw.mediaState.worldPhase || defaultWorldPhase) as NonNullable<FullGameSave['mediaState']>['worldPhase'],
        channelStatuses: raw.mediaState.channelStatuses ?? {},
        facilityStates: raw.mediaState.facilityStates ?? {},
        reporterStates: raw.mediaState.reporterStates ?? {},
        broadcastHistory: Array.isArray(raw.mediaState.broadcastHistory) ? raw.mediaState.broadcastHistory : [],
        emergencyRecordings: Array.isArray(raw.mediaState.emergencyRecordings) ? raw.mediaState.emergencyRecordings : [],
        interactedTerminalIds: Array.isArray(raw.mediaState.interactedTerminalIds) ? raw.mediaState.interactedTerminalIds : [],
        inspectedStudioIds: Array.isArray(raw.mediaState.inspectedStudioIds) ? raw.mediaState.inspectedStudioIds : [],
        commsHealthPct: Number.isFinite(raw.mediaState.commsHealthPct) ? raw.mediaState.commsHealthPct : 100,
        lastUpdatedAt: raw.mediaState.lastUpdatedAt ?? Date.now(),
      }
    : {
        version: 1,
        activeChannelId: 'oakridge_news_24',
        activeRadioChannelId: 'oakridge_radio',
        worldPhase: defaultWorldPhase,
        asteroidStageIndex: (raw.dayCount ?? 1) >= 2 ? 4 : 0,
        liveIncidentStage: 'standby',
        liveIncidentTimer: 0,
        liveIncidentReporterId: 'rep_field_01',
        channelStatuses: {},
        facilityStates: {},
        reporterStates: {},
        broadcastHistory: [],
        emergencyRecordings: [],
        interactedTerminalIds: [],
        inspectedStudioIds: [],
        commsHealthPct: Math.round((raw.globalOutbreakState?.powerGridStability ?? 1) * 100),
        lastUpdatedAt: Date.now(),
      };

  return {
    ...raw,
    saveVersion: CURRENT_SAVE_VERSION,
    earthOrigin,
    playerStats: stats,
    discoveredChunks: Array.isArray(raw.discoveredChunks) ? raw.discoveredChunks : ['0_0'],
    waypoints: Array.isArray(raw.waypoints) ? raw.waypoints : [],
    chunkModifications: raw.chunkModifications ?? {},
    bounties: Array.isArray(raw.bounties) ? raw.bounties : undefined,
    structures: Array.isArray(raw.structures) ? raw.structures : [],
    quests: Array.isArray(raw.quests) ? raw.quests : [],
    mediaState,
  };
}

function readLocalStorageSave(slotId: string): FullGameSave | null {
  try {
    if (typeof localStorage === 'undefined' || !activeAccountScope.isAuthenticated) return null;
    const candidates = [
      parseSave(localStorage.getItem(primaryKeyFor(slotId)), slotId),
      parseSave(localStorage.getItem(backupKeyFor(slotId)), slotId),
      parseSave(localStorage.getItem(stagingKeyFor(slotId)), slotId),
    ].filter((save): save is FullGameSave => save !== null);
    return candidates.sort((a, b) => b.metadata.timestamp - a.metadata.timestamp)[0] ?? null;
  } catch {
    return null;
  }
}

export function writeLocalStorageSaveSync(saveData: FullGameSave): void {
  try {
    if (typeof localStorage === 'undefined' || !activeAccountScope.isAuthenticated) return;
    const versioned = { ...saveData, saveVersion: CURRENT_SAVE_VERSION };
    localStorage.setItem(primaryKeyFor(versioned.metadata.id), JSON.stringify(versioned));
  } catch (e) {
    console.warn('LocalStorage mirror write skipped:', e);
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(getScopedDbName(), DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_SAVES)) {
        db.createObjectStore(STORE_SAVES, { keyPath: 'metadata.id' });
      }
      if (!db.objectStoreNames.contains(STORE_METADATA)) {
        db.createObjectStore(STORE_METADATA, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveGameToSlot(saveData: FullGameSave): Promise<void> {
  const scopeSnapshot = { ...activeAccountScope };
  const versioned = migrateSaveData(saveData);
  if (!isValidSave(versioned, versioned.metadata.id)) {
    throw new Error('Refusing to persist an invalid checkpoint.');
  }
  const slotId = versioned.metadata.id;
  const queueKey = `${scopeSnapshot.userId}:${slotId}`;
  const previous = slotWriteQueues.get(queueKey) ?? Promise.resolve();

  const write = previous.catch(() => undefined).then(async () => {
    const serialized = JSON.stringify(versioned);
    let committed = false;

    if (scopeSnapshot.isAuthenticated) {
      try {
        await upsertServerSaveSlot(versioned);
        committed = true;
      } catch (err) {
        console.warn('Server SQLite save sync deferred; preserving scoped local mirror:', err);
      }
    }

    if (scopeSnapshot.isAuthenticated) {
      try {
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction([STORE_SAVES, STORE_METADATA], 'readwrite');
          tx.objectStore(STORE_SAVES).put(versioned);
          tx.objectStore(STORE_METADATA).put(versioned.metadata);
          tx.oncomplete = () => { committed = true; db.close(); resolve(); };
          tx.onerror = () => { const error = tx.error ?? new Error('Checkpoint transaction failed'); db.close(); reject(error); };
          tx.onabort = () => { const error = tx.error ?? new Error('Checkpoint transaction aborted'); db.close(); reject(error); };
        });
      } catch (err) {
        console.warn('IndexedDB checkpoint commit failed; checking local backup:', err);
      }

      if (typeof localStorage !== 'undefined') {
        try {
          const pKey = primaryKeyFor(slotId);
          const oldPrimary = localStorage.getItem(pKey);
          if (oldPrimary && parseSave(oldPrimary, slotId)) {
            localStorage.setItem(backupKeyFor(slotId), oldPrimary);
          }
          localStorage.setItem(stagingKeyFor(slotId), serialized);
          const staged = parseSave(localStorage.getItem(stagingKeyFor(slotId)), slotId);
          if (!staged || staged.metadata.timestamp !== versioned.metadata.timestamp) {
            throw new Error('Staged checkpoint verification failed.');
          }
          localStorage.setItem(pKey, serialized);
          localStorage.removeItem(stagingKeyFor(slotId));
          committed = true;
        } catch (err) {
          try { localStorage.removeItem(stagingKeyFor(slotId)); } catch {}
          if (!committed) throw err;
        }
      }
    }

    if (!committed) {
      throw new Error('Sign in or start a guest session to save world checkpoints.');
    }
  });

  slotWriteQueues.set(queueKey, write);
  try {
    await write;
  } finally {
    if (slotWriteQueues.get(queueKey) === write) {
      slotWriteQueues.delete(queueKey);
    }
  }
}

export async function loadGameFromSlot(slotId: string): Promise<FullGameSave | null> {
  if (!activeAccountScope.isAuthenticated) return null;
  await waitForSlotWrites(slotId);

  let serverSave: FullGameSave | null = null;
  try {
    const raw = await getServerSaveSlot(slotId);
    if (raw && isValidSave(raw, slotId)) {
      serverSave = migrateSaveData(raw);
    }
  } catch (err) {
    console.warn('Server save fetch failed, checking scoped local cache:', err);
  }

  let idbSave: FullGameSave | null = null;
  try {
    const db = await openDatabase();
    idbSave = await new Promise<FullGameSave | null>((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, 'readonly');
      const store = tx.objectStore(STORE_SAVES);
      const req = store.get(slotId);
      req.onsuccess = () => {
        const res = isValidSave(req.result, slotId) ? migrateSaveData(req.result) : null;
        db.close();
        resolve(res);
      };
      req.onerror = () => {
        const err = req.error;
        db.close();
        reject(err);
      };
    });
  } catch {}

  const localSave = readLocalStorageSave(slotId);
  const candidates = [serverSave, idbSave, localSave].filter((s): s is FullGameSave => s !== null);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (b.metadata.timestamp ?? 0) - (a.metadata.timestamp ?? 0));
  return candidates[0];
}

export async function getAllSaveSlots(): Promise<SaveSlotMetadata[]> {
  if (!activeAccountScope.isAuthenticated) return [];
  await waitForAllSlotWrites();
  const merged = new Map<string, SaveSlotMetadata>();

  try {
    const serverRes = await listServerSaveSlots();
    if (serverRes.userId === activeAccountScope.userId) {
      for (const s of serverRes.saves) {
        const meta: SaveSlotMetadata = {
          id: s.saveId,
          name: s.saveName,
          characterName: String(s.metadata?.characterName || 'Survivor'),
          dayCount: s.survivalDay,
          timeString: String(s.metadata?.timeString || '08:00'),
          timestamp: s.saveTimestamp,
          difficulty: (s.metadata?.difficulty as SaveSlotMetadata['difficulty']) || 'standard',
          gameMode: (s.metadata?.gameMode as SaveSlotMetadata['gameMode']) || 'story',
          campaignDay: typeof s.metadata?.campaignDay === 'number' ? s.metadata.campaignDay : s.survivalDay,
          missionNumber: typeof s.metadata?.missionNumber === 'number' ? s.metadata.missionNumber : undefined,
          missionTitle: typeof s.metadata?.missionTitle === 'string' ? s.metadata.missionTitle : undefined,
          checkpointId: typeof s.metadata?.checkpointId === 'string' ? s.metadata.checkpointId : undefined,
          progressPercent: typeof s.metadata?.progressPercent === 'number' ? s.metadata.progressPercent : undefined,
          isFreeExploration: Boolean(s.metadata?.isFreeExploration),
        };
        merged.set(meta.id, meta);
      }
    }
  } catch (err) {
    console.warn('Could not list server save slots, falling back to scoped local store:', err);
  }

  try {
    const db = await openDatabase();
    const idbSlots = await new Promise<SaveSlotMetadata[]>((resolve, reject) => {
      const tx = db.transaction(STORE_METADATA, 'readonly');
      const store = tx.objectStore(STORE_METADATA);
      const req = store.getAll();
      req.onsuccess = () => {
        const res = req.result || [];
        db.close();
        resolve(res);
      };
      req.onerror = () => {
        const err = req.error;
        db.close();
        reject(err);
      };
    });
    for (const meta of idbSlots) {
      if (meta?.id) {
        const existing = merged.get(meta.id);
        if (!existing || meta.timestamp > existing.timestamp) {
          merged.set(meta.id, meta);
        }
      }
    }
  } catch {}

  try {
    if (typeof localStorage !== 'undefined') {
      const prefix = getPrimaryPrefix();
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(prefix)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let candidateId = '';
        try { candidateId = (JSON.parse(raw) as FullGameSave)?.metadata?.id ?? ''; } catch { continue; }
        if (!candidateId) continue;
        const parsed = parseSave(raw, candidateId);
        if (!parsed) continue;
        const existing = merged.get(candidateId);
        if (!existing || parsed.metadata.timestamp > existing.timestamp) {
          merged.set(candidateId, parsed.metadata);
        }
      }
    }
  } catch {}

  return Array.from(merged.values()).sort((a, b) => b.timestamp - a.timestamp);
}

export async function renameSaveSlot(slotId: string, newName: string): Promise<string> {
  const trimmed = newName.trim().slice(0, 80);
  if (!trimmed) throw new Error('Save name cannot be empty.');
  let finalName = trimmed;

  if (activeAccountScope.isAuthenticated) {
    try {
      const res = await renameServerSaveSlot(slotId, trimmed);
      finalName = res.saveName;
    } catch (err) {
      console.warn('Server rename failed:', err);
    }
  }

  const localCopy = await loadGameFromSlot(slotId);
  if (localCopy) {
    localCopy.metadata.name = finalName;
    try {
      const db = await openDatabase();
      await new Promise<void>((resolve) => {
        const tx = db.transaction([STORE_SAVES, STORE_METADATA], 'readwrite');
        tx.objectStore(STORE_SAVES).put(localCopy);
        tx.objectStore(STORE_METADATA).put(localCopy.metadata);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); resolve(); };
      });
    } catch {}
    writeLocalStorageSaveSync(localCopy);
  }
  return finalName;
}

export async function deleteSaveSlot(slotId: string): Promise<void> {
  if (activeAccountScope.isAuthenticated) {
    try {
      await deleteServerSaveSlot(slotId);
    } catch (err) {
      console.warn('Server save delete warning:', err);
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(primaryKeyFor(slotId));
      localStorage.removeItem(backupKeyFor(slotId));
      localStorage.removeItem(stagingKeyFor(slotId));
    }
  } catch {}
  try {
    const db = await openDatabase();
    return await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_SAVES, STORE_METADATA], 'readwrite');
      tx.objectStore(STORE_SAVES).delete(slotId);
      tx.objectStore(STORE_METADATA).delete(slotId);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { const err = tx.error; db.close(); reject(err); };
      tx.onabort = () => { const err = tx.error; db.close(); reject(err); };
    });
  } catch (err) {
    console.warn('IndexedDB delete failed:', err);
  }
}

export async function exportSaveSlotAsJson(
  slotId: string
): Promise<{ filename: string; json: string } | null> {
  const save = await loadGameFromSlot(slotId);
  if (!save) return null;

  const safeSlot = (save.metadata?.id || slotId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const day = save.dayCount || save.metadata?.dayCount || 1;
  const filename = `last-sanctuary-${safeSlot}-day${day}.json`;
  const json = JSON.stringify(save, null, 2);
  return { filename, json };
}

export async function downloadSaveSlotJson(slotId: string): Promise<boolean> {
  const exported = await exportSaveSlotAsJson(slotId);
  if (!exported) return false;

  const blob = new Blob([exported.json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = exported.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function validateAndImportSaveJson(
  rawJson: string,
  targetSlotId?: string
): Promise<SaveSlotMetadata> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid Last Sanctuary save backup.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Save file does not contain a valid save object.');
  }

  const candidate = parsed as Partial<FullGameSave>;
  if (
    !candidate.metadata ||
    typeof candidate.metadata !== 'object' ||
    !Array.isArray(candidate.playerPosition) ||
    candidate.playerPosition.length !== 3 ||
    !candidate.playerStats ||
    !Array.isArray(candidate.inventory) ||
    !Array.isArray(candidate.hotbar)
  ) {
    throw new Error('Missing required survival save fields (metadata, position, stats, or inventory).');
  }

  const slotId =
    targetSlotId ||
    (typeof candidate.metadata.id === 'string' && candidate.metadata.id.trim().length > 0
      ? candidate.metadata.id.trim()
      : `imported_${Date.now()}`);

  const importedMeta: SaveSlotMetadata = {
    ...candidate.metadata,
    id: slotId,
    name: targetSlotId
      ? targetSlotId === 'autosave'
        ? 'Autosave Slot'
        : targetSlotId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : candidate.metadata.name || `Imported Save (${slotId})`,
    timestamp: Date.now(),
  };

  const normalizedSave = migrateSaveData({
    ...(candidate as FullGameSave),
    metadata: importedMeta,
  });

  await saveGameToSlot(normalizedSave);
  return importedMeta;
}
