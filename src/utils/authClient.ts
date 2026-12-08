import type {
  ActiveSessionInfo,
  AuthSessionSnapshot,
  AuthUser,
  CredentialHistoryItem,
  DbAchievementItem,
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

export async function safeCopyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe/mobile contexts
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function downloadCredentialBackupFile(params: {
  userId: string;
  username: string;
  email?: string | null;
  credential256: string;
}): void {
  const formatted = params.credential256.match(/.{1,32}/g)?.join('\n') ?? params.credential256;
  const content = [
    '====================================================================',
    'LAST SANCTUARY: ULTIMATE SURVIVAL WORLD — CRYPTOGRAPHIC BACKUP CARD',
    '====================================================================',
    `Survivor ID   : ${params.userId}`,
    `Username      : ${params.username}`,
    `Email Address : ${params.email || 'N/A'}`,
    `Generated At  : ${new Date().toISOString()}`,
    '',
    '256-DECIMAL-DIGIT ACCOUNT CREDENTIAL (~850 BITS ENTROPY BEARER SECRET):',
    formatted,
    '',
    'COMPACT SINGLE-LINE CREDENTIAL:',
    params.credential256,
    '',
    'SECURITY WARNING:',
    '- Store this backup offline in a password manager or locked drive.',
    '- The server stores ONLY a salted scrypt hash and CANNOT recover this',
    '  plaintext credential later.',
    '- Anyone possessing this credential can log in or recover your password.',
    '- This bearer credential is NOT an encryption key for your save data.',
    '====================================================================',
    '',
  ].join('\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `last-sanctuary-${params.userId}-credential-backup.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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
  email: string;
  username: string;
  password: string;
  policyAccepted: boolean;
}): Promise<{
  user: AuthSessionSnapshot['user'];
  accountKeyOnce: string;
  session: AuthSessionSnapshot['session'];
  credentialHistory: CredentialHistoryItem[];
  profile: SurvivorProfileData;
}> {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function confirmCredentialBackup(): Promise<{ confirmedAt: string }> {
  return apiRequest('/api/auth/confirm-credential-backup', {
    method: 'POST',
    body: '{}',
  });
}

export async function loginWithPassword(params: {
  identifier: string;
  password: string;
}): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: params.identifier, username: params.identifier, password: params.password }),
  });
}

export async function loginWithAccountKey(params: {
  identifier?: string;
  accountKey: string;
}): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/login-key', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function recoverPasswordWithKey(params: {
  identifier: string;
  accountKey: string;
  newPassword: string;
}): Promise<{ recovered: boolean; sessionsRevoked: boolean }> {
  return apiRequest('/api/auth/recover-password', {
    method: 'POST',
    body: JSON.stringify({
      identifier: params.identifier,
      username: params.identifier,
      accountKey: params.accountKey,
      newPassword: params.newPassword,
    }),
  });
}

export async function startGuestSession(): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/guest', { method: 'POST', body: '{}' });
}

export async function rotateGuestSession(): Promise<AuthSessionSnapshot> {
  return apiRequest('/api/auth/guest/rotate', { method: 'POST', body: '{}' });
}

export async function upgradeGuestToRegistered(params: {
  email: string;
  username: string;
  password: string;
  confirmGuestTransfer: boolean;
  transferProgress: boolean;
}): Promise<{
  upgraded: boolean;
  user: AuthSessionSnapshot['user'];
  accountKeyOnce: string;
  credentialHistory: CredentialHistoryItem[];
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
}): Promise<{
  rotated: boolean;
  accountKeyOnce: string;
  credentialVersion: number;
  rotatedAt: string;
  credentialHistory: CredentialHistoryItem[];
}> {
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
  user?: AuthUser;
  profile: SurvivorProfileData;
  activeSessions: ActiveSessionInfo[];
  credentialHistory?: CredentialHistoryItem[];
  achievements?: DbAchievementItem[];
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
