export interface OwnerVaultPayload {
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

export type SecuritySource = 'env' | 'claimed' | 'unclaimed';

export interface OwnerVaultStatus {
  configured: boolean;
  source: SecuritySource;
  hasVaultData: boolean;
}

export interface AuthVaultResponse {
  token: string;
  expiresInMs: number;
  source: SecuritySource;
  records: OwnerVaultPayload;
  needsRecoveryNotice?: boolean;
}

export function createEmptyVaultTemplate(): OwnerVaultPayload {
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

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export async function fetchOwnerSecurityStatus(): Promise<OwnerVaultStatus> {
  const res = await fetch('/api/owner-vault/status', {
    method: 'GET',
    cache: 'no-store',
  });
  return parseJsonResponse<OwnerVaultStatus>(res);
}

export async function setupOwnerSecurityVault(
  password: string,
  records: OwnerVaultPayload
): Promise<AuthVaultResponse> {
  const res = await fetch('/api/owner-vault/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, records }),
  });
  return parseJsonResponse<AuthVaultResponse>(res);
}

export async function loginOwnerSecurityVault(password: string): Promise<AuthVaultResponse> {
  const res = await fetch('/api/owner-vault/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return parseJsonResponse<AuthVaultResponse>(res);
}

export async function updateOwnerSecurityRecords(
  token: string,
  records: OwnerVaultPayload,
  newPassword?: string
): Promise<{ records: OwnerVaultPayload; source: SecuritySource }> {
  const res = await fetch('/api/owner-vault/records', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      records,
      ...(newPassword && newPassword.trim().length > 0 ? { newPassword: newPassword.trim() } : {}),
    }),
  });
  return parseJsonResponse<{ records: OwnerVaultPayload; source: SecuritySource }>(res);
}

export async function logoutOwnerSecurityVault(token: string): Promise<void> {
  await fetch('/api/owner-vault/logout', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  }).catch(() => {
    // Session token also clears locally regardless of network state
  });
}
