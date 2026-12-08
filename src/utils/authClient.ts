import type {
  ActiveSessionInfo,
  AuthSessionSnapshot,
  PolicyDocument,
  PolicyStatus,
  SurvivorProfileData,
} from '../types/auth';
import type { FullGameSave, SaveSlotMetadata } from '../types/game';

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'LastSanctuaryClient');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status}).`);
  }
  return data;
}

export async function fetchCurrentPolicy(): Promise<
  { policy: PolicyDocument } & PolicyStatus
> {
  return apiRequest('/api/policy/current');
}

export async function acceptCurrentPolicy(version: string): Promise<{
  accepted: boolean;
  policyVersion: string;
  acceptedAt: string;
}> {
  return apiRequest('/api/policy/accept', {
    method: 'POST',
    body: JSON.stringify({ version }),
  });
}

export async function fetchAuthSession(): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/session');
}

export async function registerAccount(params: {
  username: string;
  password: string;
  policyAccepted: boolean;
}): Promise<{
  user: AuthSessionSnapshot['user'];
  accountKeyOnce: string;
  session: AuthSessionSnapshot['session'];
  profile: SurvivorProfileData;
}> {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function loginWithPassword(params: {
  username: string;
  password: string;
}): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function loginWithAccountKey(accountKey: string): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/login-key', {
    method: 'POST',
    body: JSON.stringify({ accountKey }),
  });
}

export async function recoverPasswordWithKey(params: {
  username: string;
  accountKey: string;
  newPassword: string;
}): Promise<{ recovered: boolean; sessionsRevoked: boolean }> {
  return apiRequest('/api/auth/recover-password', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function startGuestSession(): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/guest', { method: 'POST', body: '{}' });
}

export async function rotateGuestSession(): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/guest/rotate', { method: 'POST', body: '{}' });
}

export async function upgradeGuestToRegistered(params: {
  username: string;
  password: string;
  confirmGuestTransfer: boolean;
  transferProgress: boolean;
}): Promise<{
  upgraded: boolean;
  user: AuthSessionSnapshot['user'];
  accountKeyOnce: string;
  profile: SurvivorProfileData;
}> {
  return apiRequest('/api/auth/upgrade-guest', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function rotateAccountKeyWithReauth(reauth: {
  currentPassword?: string;
  currentAccountKey?: string;
}): Promise<{ rotated: boolean; accountKeyOnce: string }> {
  return apiRequest('/api/auth/rotate-key', {
    method: 'POST',
    body: JSON.stringify(reauth),
  });
}

export async function changePasswordWithReauth(params: {
  currentPassword?: string;
  currentAccountKey?: string;
  newPassword: string;
}): Promise<{ updated: boolean; sessionVersion: number }> {
  return apiRequest('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function rotateActiveSession(): Promise<{
  rotated: boolean;
  activeSessions: ActiveSessionInfo[];
}> {
  return apiRequest('/api/auth/rotate-session', { method: 'POST', body: '{}' });
}

export async function revokeSessionById(sessionId: string): Promise<{
  revoked: boolean;
  revokedCurrentSession: boolean;
  activeSessions: ActiveSessionInfo[];
}> {
  return apiRequest(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, {
    method: 'POST',
    body: '{}',
  });
}

export async function logoutCurrentSession(): Promise<void> {
  await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' });
}

export async function logoutAllDevices(): Promise<{ loggedOutAll: boolean; revokedCount: number }> {
  return apiRequest('/api/auth/logout-all', { method: 'POST', body: '{}' });
}

export async function deleteAccountWithReauth(params: {
  currentPassword?: string;
  currentAccountKey?: string;
  confirmPhrase: string;
}): Promise<{ deleted: boolean }> {
  return apiRequest('/api/auth/delete-account', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchSurvivorProfile(): Promise<{
  profile: SurvivorProfileData;
  activeSessions: ActiveSessionInfo[];
}> {
  return apiRequest('/api/profile');
}

export async function updateSurvivorProfile(
  patch: Partial<SurvivorProfileData>
): Promise<{ profile: SurvivorProfileData }> {
  return apiRequest('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function listServerSaveSlots(): Promise<{
  userId: string;
  isGuest: boolean;
  saves: Array<{
    saveId: string;
    saveName: string;
    survivalDay: number;
    saveTimestamp: number;
    isTemporary: boolean;
    metadata: Partial<SaveSlotMetadata>;
  }>;
}> {
  return apiRequest('/api/saves');
}

export async function getServerSaveSlot(saveId: string): Promise<FullGameSave | null> {
  try {
    const res = await apiRequest<{ save: { worldState: FullGameSave } }>(
      `/api/saves/${encodeURIComponent(saveId)}`
    );
    return res.save?.worldState ?? null;
  } catch {
    return null;
  }
}

export async function upsertServerSaveSlot(saveData: FullGameSave): Promise<void> {
  await apiRequest(`/api/saves/${encodeURIComponent(saveData.metadata.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ worldState: saveData }),
  });
}

export async function renameServerSaveSlot(saveId: string, name: string): Promise<{ saveName: string }> {
  return apiRequest(`/api/saves/${encodeURIComponent(saveId)}/rename`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function deleteServerSaveSlot(saveId: string): Promise<void> {
  await apiRequest(`/api/saves/${encodeURIComponent(saveId)}`, {
    method: 'DELETE',
  });
}
