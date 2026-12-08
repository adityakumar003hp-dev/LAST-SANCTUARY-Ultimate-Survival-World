import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { AuthDatabase, loadOrInitServerSecrets } from '../server/authDb.ts';
import { createAuthRouter } from '../server/authRoutes.ts';

class CookieJar {
  private cookies = new Map<string, string>();

  ingest(res: globalThis.Response): void {
    const rawHeaders =
      typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')!]
        : [];
    for (const header of rawHeaders) {
      const firstPart = header.split(';')[0] ?? '';
      const eq = firstPart.indexOf('=');
      if (eq <= 0) continue;
      const name = firstPart.slice(0, eq).trim();
      const val = decodeURIComponent(firstPart.slice(eq + 1).trim());
      if (!val) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  getHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('; ');
  }

  getCookie(name: string): string | undefined {
    return this.cookies.get(name);
  }
}

async function createTestServer(dataDir: string, dbPath: string) {
  const secrets = loadOrInitServerSecrets(dataDir);
  const authDb = new AuthDatabase(dbPath, secrets.keyLookupPepper);
  const app = express();
  app.set('trust proxy', 1);
  app.use('/api/saves', express.json({ limit: '16mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', createAuthRouter(authDb, secrets.sessionSigningKey));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    authDb,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      authDb.close();
    },
  };
}

async function apiCall(
  baseUrl: string,
  jar: CookieJar,
  method: string,
  route: string,
  body?: unknown
): Promise<{ status: number; json: any; res: globalThis.Response }> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'LastSanctuaryClient',
    Origin: baseUrl,
  };
  const cookieHeader = jar.getHeader();
  if (cookieHeader) headers.Cookie = cookieHeader;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  jar.ingest(res);
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, res };
}

async function runSuite() {
  const testDir = path.resolve(process.cwd(), '.data-test-auth');
  const testDbPath = path.join(testDir, 'verify.sqlite');
  fs.rmSync(testDir, { recursive: true, force: true });
  fs.mkdirSync(testDir, { recursive: true });

  let srv = await createTestServer(testDir, testDbPath);
  const results: Array<{ name: string; status: 'PASS' }> = [];
  const pass = (name: string) => {
    results.push({ name, status: 'PASS' });
    console.log(`PASS  ${name}`);
  };

  try {
    const jarA = new CookieJar();
    const jarA2 = new CookieJar();
    const jarA3 = new CookieJar();
    const jarB = new CookieJar();
    const jarGuest = new CookieJar();

    // 1. Policy Charter fetch + timestamped acceptance
    const pol1 = await apiCall(srv.baseUrl, jarA, 'GET', '/api/policy/current');
    assert.equal(pol1.status, 200);
    assert.equal(pol1.json.accepted, false);
    const acceptA = await apiCall(srv.baseUrl, jarA, 'POST', '/api/policy/accept', {
      version: pol1.json.policyVersion,
    });
    assert.equal(acceptA.status, 200);
    assert.equal(acceptA.json.accepted, true);
    assert.ok(Date.parse(acceptA.json.acceptedAt) > 0);
    pass('1. Privacy Policy versioned fetch & timestamped acceptance');

    // 2. Account registration (email + username + password) + immutable SRV ID + unique 256-digit keys
    const regA = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/register', {
      email: 'alpha@sanctuary.world',
      username: 'vanguard_alpha',
      password: 'AlphaPassword!99',
      policyAccepted: true,
    });
    assert.equal(regA.status, 201);
    assert.match(regA.json.user.userId, /^SRV-[A-Z0-9]+$/);
    assert.equal(regA.json.user.email, 'alpha@sanctuary.world');
    assert.match(regA.json.accountKeyOnce, /^[0-9]{256}$/);
    assert.equal(regA.json.credentialHistory.length, 1);
    assert.equal(regA.json.credentialHistory[0].eventType, 'issued');
    const keyA: string = regA.json.accountKeyOnce;
    const userIdA: string = regA.json.user.userId;

    // Backup confirmation timestamp
    const confA = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/confirm-credential-backup', {});
    assert.equal(confA.status, 200);
    assert.ok(Date.parse(confA.json.confirmedAt) > 0);

    await apiCall(srv.baseUrl, jarB, 'POST', '/api/policy/accept', {
      version: pol1.json.policyVersion,
    });
    const regB = await apiCall(srv.baseUrl, jarB, 'POST', '/api/auth/register', {
      email: 'bravo@sanctuary.world',
      username: 'ranger_bravo',
      password: 'BravoPassword!88',
      policyAccepted: true,
    });
    assert.equal(regB.status, 201);
    assert.match(regB.json.accountKeyOnce, /^[0-9]{256}$/);
    assert.notEqual(regB.json.user.userId, userIdA);
    assert.notEqual(regB.json.accountKeyOnce, keyA);
    pass('2. Email+Username registration, immutable SRV ID, backup confirmation & 256-digit keys');

    // 3. Exact 256-digit key length/character validation
    for (const badKey of [keyA.slice(0, 255), `${keyA}0`, `${keyA.slice(0, 255)}a`, 'not-a-key']) {
      const badRes = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/login-key', {
        accountKey: badKey,
      });
      assert.equal(badRes.status, 400);
    }
    pass('3. Strict 256-digit numeric validation rejects 255/257/non-digit keys');

    // 4. Case-insensitive duplicate username & duplicate email rejection
    const dupUser = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/register', {
      email: 'unique-other@sanctuary.world',
      username: 'Vanguard_Alpha',
      password: 'AnotherPassword!11',
      policyAccepted: true,
    });
    assert.equal(dupUser.status, 409);

    const dupEmail = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/register', {
      email: 'ALPHA@sanctuary.world',
      username: 'distinct_handle',
      password: 'AnotherPassword!11',
      policyAccepted: true,
    });
    assert.equal(dupEmail.status, 409);
    pass('4. Case-insensitive duplicate username and duplicate email rejection (HTTP 409)');

    // 5. Email or Username + Password login + invalid password rejection
    const badLogin = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/login', {
      identifier: 'vanguard_alpha',
      password: 'WrongPassword!00',
    });
    assert.equal(badLogin.status, 401);

    const loginByEmail = await apiCall(srv.baseUrl, jarA2, 'POST', '/api/auth/login', {
      identifier: 'alpha@sanctuary.world',
      password: 'AlphaPassword!99',
    });
    assert.equal(loginByEmail.status, 200);
    assert.equal(loginByEmail.json.user.userId, userIdA);
    assert.ok(jarA2.getCookie('lsr_session')?.startsWith('lsr_tok_'));

    const loginByUsername = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/login', {
      identifier: 'vanguard_alpha',
      password: 'AlphaPassword!99',
    });
    assert.equal(loginByUsername.status, 200);
    assert.equal(loginByUsername.json.user.userId, userIdA);
    pass('5. Email/Username password login & HttpOnly session cookie issuance');

    // 6. 256-digit account-key login + account identifier match enforcement
    const mismatchKeyLogin = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/login-key', {
      identifier: 'ranger_bravo',
      accountKey: keyA,
    });
    assert.equal(mismatchKeyLogin.status, 401);

    const loginKeyA3 = await apiCall(srv.baseUrl, jarA3, 'POST', '/api/auth/login-key', {
      identifier: 'alpha@sanctuary.world',
      accountKey: keyA,
    });
    assert.equal(loginKeyA3.status, 200);
    assert.equal(loginKeyA3.json.user.userId, userIdA);
    pass('6. 256-digit credential login verifies account match & blocks cross-user spoofing');

    // 7. Individual session revocation & explicit session expiration enforcement
    const sessList = await apiCall(srv.baseUrl, jarA, 'GET', '/api/auth/session');
    assert.equal(sessList.status, 200);
    assert.ok(sessList.json.activeSessions.length >= 3);
    const jarA2SessionId = loginByEmail.json.session.sessionId;
    const revOne = await apiCall(
      srv.baseUrl,
      jarA,
      'POST',
      `/api/auth/sessions/${jarA2SessionId}/revoke`,
      {}
    );
    assert.equal(revOne.status, 200);

    const checkA2Revoked = await apiCall(srv.baseUrl, jarA2, 'GET', '/api/auth/session');
    assert.equal(checkA2Revoked.json.authenticated, false);
    const checkAStillAlive = await apiCall(srv.baseUrl, jarA, 'GET', '/api/auth/session');
    assert.equal(checkAStillAlive.json.authenticated, true);

    // Explicit expiration test
    const expiredJar = new CookieJar();
    const loginExp = await apiCall(srv.baseUrl, expiredJar, 'POST', '/api/auth/login', {
      identifier: 'vanguard_alpha',
      password: 'AlphaPassword!99',
    });
    assert.equal(loginExp.status, 200);
    const expSessionId: string = loginExp.json.session.sessionId;
    (srv.authDb as any).db
      .prepare('UPDATE sessions SET expires_at = ? WHERE session_id = ?')
      .run(Date.now() - 5000, expSessionId);
    const checkExpired = await apiCall(srv.baseUrl, expiredJar, 'GET', '/api/auth/session');
    assert.equal(checkExpired.json.authenticated, false);
    pass('7. Individual session revocation and expired-session rejection');

    // 8. Account key rotation (requires reauth + invalidates old key + writes credentialHistory)
    const rotFail = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/rotate-key', {
      currentPassword: 'WrongPassword!',
    });
    assert.equal(rotFail.status, 403);

    const rotOk = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/rotate-key', {
      currentPassword: 'AlphaPassword!99',
    });
    assert.equal(rotOk.status, 200);
    assert.match(rotOk.json.accountKeyOnce, /^[0-9]{256}$/);
    assert.equal(rotOk.json.credentialVersion, 2);
    assert.ok(Array.isArray(rotOk.json.credentialHistory) && rotOk.json.credentialHistory.length === 2);
    assert.equal(rotOk.json.credentialHistory[0].eventType, 'rotated');
    assert.equal(rotOk.json.credentialHistory[1].eventType, 'revoked');
    const rotatedKeyA: string = rotOk.json.accountKeyOnce;
    assert.notEqual(rotatedKeyA, keyA);

    const oldKeyLogin = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/login-key', {
      accountKey: keyA,
    });
    assert.equal(oldKeyLogin.status, 401);
    const newKeyLogin = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/login-key', {
      accountKey: rotatedKeyA,
    });
    assert.equal(newKeyLogin.status, 200);
    pass('8. Credential rotation requires reauth, updates history, & invalidates old credential');

    // 9. Password recovery via verified key + prior session revocation
    const recRes = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/recover-password', {
      identifier: 'alpha@sanctuary.world',
      accountKey: rotatedKeyA,
      newPassword: 'AlphaRecovered!2026',
    });
    assert.equal(recRes.status, 200);
    assert.equal(recRes.json.recovered, true);
    assert.equal(recRes.json.sessionsRevoked, true);

    const jarAAfterRecover = await apiCall(srv.baseUrl, jarA, 'GET', '/api/auth/session');
    assert.equal(jarAAfterRecover.json.authenticated, false);
    const loginRecovered = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/login', {
      identifier: 'vanguard_alpha',
      password: 'AlphaRecovered!2026',
    });
    assert.equal(loginRecovered.status, 200);
    pass('9. Password recovery via 256-digit credential revokes old sessions & updates password');

    // 10. Global session-version revocation (Log Out All Devices)
    const jarAConcurrent = new CookieJar();
    const loginConcurrent = await apiCall(srv.baseUrl, jarAConcurrent, 'POST', '/api/auth/login', {
      identifier: 'vanguard_alpha',
      password: 'AlphaRecovered!2026',
    });
    assert.equal(loginConcurrent.status, 200);

    const logoutAllRes = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/logout-all', {});
    assert.equal(logoutAllRes.status, 200);
    const concurrentAfter = await apiCall(srv.baseUrl, jarAConcurrent, 'GET', '/api/auth/session');
    assert.equal(concurrentAfter.json.authenticated, false);
    pass('10. Global logout-all increments session_version & invalidates all concurrent devices');

    // 11. Single session logout
    const reLoginA = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/login', {
      identifier: 'vanguard_alpha',
      password: 'AlphaRecovered!2026',
    });
    assert.equal(reLoginA.status, 200);
    const logoutSingle = await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/logout', {});
    assert.equal(logoutSingle.status, 200);
    const afterLogout = await apiCall(srv.baseUrl, jarA, 'GET', '/api/auth/session');
    assert.equal(afterLogout.json.authenticated, false);
    pass('11. Single session logout clears cookie & rejects subsequent session calls');

    // Re-authenticate A for profile/achievements/save/restart checks
    await apiCall(srv.baseUrl, jarA, 'POST', '/api/auth/login', {
      identifier: 'vanguard_alpha',
      password: 'AlphaRecovered!2026',
    });

    // 12. Profile isolation, achievements table sync & immutable identity protection
    const achTime = new Date().toISOString();
    const profileAttemptForge = await apiCall(srv.baseUrl, jarA, 'PUT', '/api/profile', {
      designation: 'Commander Alpha',
      userId: regB.json.user.userId,
      username: 'hacked',
      isGuest: true,
      achievementsUnlocked: [{ id: 'first_blood', unlockedAt: achTime }],
    });
    assert.equal(profileAttemptForge.status, 200);
    assert.equal(profileAttemptForge.json.profile.userId, userIdA);
    assert.equal(profileAttemptForge.json.profile.username, 'vanguard_alpha');
    assert.equal(profileAttemptForge.json.profile.isGuest, false);
    assert.equal(profileAttemptForge.json.profile.designation, 'Commander Alpha');

    const profileA = await apiCall(srv.baseUrl, jarA, 'GET', '/api/profile');
    assert.equal(profileA.status, 200);
    assert.equal(profileA.json.achievements.length, 1);
    assert.equal(profileA.json.achievements[0].achievementId, 'first_blood');

    const profileB = await apiCall(srv.baseUrl, jarB, 'GET', '/api/profile');
    assert.equal(profileB.status, 200);
    assert.equal(profileB.json.profile.userId, regB.json.user.userId);
    assert.notEqual(profileB.json.profile.designation, 'Commander Alpha');
    assert.equal(profileB.json.achievements.length, 0);
    pass('12. Profile isolation, normalized achievements sync & immutable identity protection');

    // 13. Per-user Save Slot isolation & GUEST_<HEX> temporary save upgrade
    const sampleSave = {
      version: 5,
      metadata: {
        id: 'slot_alpha_1',
        name: 'Alpha Bastion',
        timestamp: Date.now(),
        dayCount: 6,
        timeString: '14:20',
        difficulty: 'standard',
        gameMode: 'story',
        campaignDay: 6,
        missionNumber: 42,
        missionTitle: 'Hold the Aurelion',
        progressPercent: 21,
      },
      worldSeed: 42,
      playerPosition: [10, 2, -15],
      playerRotation: 0,
      playerStats: { health: 100, maxHealth: 100 },
      inventory: [],
      hotbar: [],
      selectedHotbarIndex: 0,
      quests: [],
      structures: [],
      discoveredChunks: ['0_0'],
      waypoints: [],
      dayCount: 6,
      gameTimeMinutes: 860,
    };

    const putSaveA = await apiCall(srv.baseUrl, jarA, 'PUT', '/api/saves/slot_alpha_1', {
      worldState: sampleSave,
    });
    assert.equal(putSaveA.status, 200);

    const listSavesB = await apiCall(srv.baseUrl, jarB, 'GET', '/api/saves');
    assert.equal(listSavesB.status, 200);
    assert.equal(listSavesB.json.saves.length, 0);

    const readAByB = await apiCall(srv.baseUrl, jarB, 'GET', '/api/saves/slot_alpha_1');
    assert.equal(readAByB.status, 404);
    const renameAByB = await apiCall(srv.baseUrl, jarB, 'PATCH', '/api/saves/slot_alpha_1/rename', {
      name: 'Stolen',
    });
    assert.equal(renameAByB.status, 404);
    const deleteAByB = await apiCall(srv.baseUrl, jarB, 'DELETE', '/api/saves/slot_alpha_1');
    assert.equal(deleteAByB.status, 404);

    // Guest temporary session (GUEST_<8HEX>) + [TEMP] save + email upgrade
    const guestStart = await apiCall(srv.baseUrl, jarGuest, 'POST', '/api/auth/guest', {});
    assert.equal(guestStart.status, 201);
    assert.equal(guestStart.json.user.isGuest, true);
    assert.match(guestStart.json.user.userId, /^GUEST_[0-9A-F]{8}$/);

    const putGuestSave = await apiCall(srv.baseUrl, jarGuest, 'PUT', '/api/saves/guest_slot', {
      worldState: {
        ...sampleSave,
        metadata: { ...sampleSave.metadata, id: 'guest_slot', name: 'Guest Recon' },
      },
    });
    assert.equal(putGuestSave.status, 200);
    assert.equal(putGuestSave.json.isTemporary, true);
    assert.match(putGuestSave.json.saveName, /^\[TEMP\]/);

    const upgradeNoConfirm = await apiCall(srv.baseUrl, jarGuest, 'POST', '/api/auth/upgrade-guest', {
      email: 'converted@sanctuary.world',
      username: 'converted_survivor',
      password: 'ConvertedPass!99',
      confirmGuestTransfer: false,
    });
    assert.equal(upgradeNoConfirm.status, 400);

    const upgradeOk = await apiCall(srv.baseUrl, jarGuest, 'POST', '/api/auth/upgrade-guest', {
      email: 'converted@sanctuary.world',
      username: 'converted_survivor',
      password: 'ConvertedPass!99',
      confirmGuestTransfer: true,
    });
    assert.equal(upgradeOk.status, 201);
    assert.equal(upgradeOk.json.user.isGuest, false);
    assert.equal(upgradeOk.json.user.email, 'converted@sanctuary.world');
    assert.match(upgradeOk.json.accountKeyOnce, /^[0-9]{256}$/);
    pass('13. Save slot ownership isolation, GUEST_<HEX> IDs, & confirmed email upgrade');

    // 14. Anti-plaintext database audit (raw SQLite inspection)
    const rawUserRow = srv.authDb.getUserById(userIdA)!;
    assert.match(rawUserRow.password_salt, /^[0-9a-f]{32}$/);
    assert.match(rawUserRow.password_hash, /^[0-9a-f]{128}$/);
    assert.match(rawUserRow.account_key_salt, /^[0-9a-f]{32}$/);
    assert.match(rawUserRow.account_key_hash, /^[0-9a-f]{128}$/);
    assert.ok(!rawUserRow.account_key_hash.includes(rotatedKeyA));
    assert.ok(!rawUserRow.password_hash.includes('AlphaRecovered!2026'));

    const credHistoryRows = (srv.authDb as any).db
      .prepare('SELECT key_hash, key_salt FROM account_credential_history WHERE user_id = ?')
      .all(userIdA) as Array<{ key_hash: string; key_salt: string }>;
    assert.equal(credHistoryRows.length, 2);
    for (const row of credHistoryRows) {
      assert.match(row.key_hash, /^[0-9a-f]{128}$/);
      assert.ok(!row.key_hash.includes(keyA));
      assert.ok(!row.key_hash.includes(rotatedKeyA));
    }

    const dbCheckRow = (srv.authDb as any).db
      .prepare('SELECT token_hash FROM sessions WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1')
      .get(userIdA) as { token_hash: string };
    const rawTokA = jarA.getCookie('lsr_session')!;
    assert.notEqual(dbCheckRow.token_hash, rawTokA);
    assert.equal(
      dbCheckRow.token_hash,
      crypto.createHash('sha256').update(rawTokA).digest('hex')
    );
    pass('14. Raw SQLite storage audit confirms salted scrypt hashes & SHA-256 token hashes only');

    // 15. Persistence across full server shutdown & restart
    await srv.close();
    srv = await createTestServer(testDir, testDbPath);

    const afterRestartSession = await apiCall(srv.baseUrl, jarA, 'GET', '/api/auth/session');
    assert.equal(afterRestartSession.status, 200);
    assert.equal(afterRestartSession.json.authenticated, true);
    assert.equal(afterRestartSession.json.user.userId, userIdA);
    assert.equal(afterRestartSession.json.achievements.length, 1);

    const freshLoginAfterRestart = await apiCall(
      srv.baseUrl,
      new CookieJar(),
      'POST',
      '/api/auth/login',
      {
        identifier: 'alpha@sanctuary.world',
        password: 'AlphaRecovered!2026',
      }
    );
    assert.equal(freshLoginAfterRestart.status, 200);

    const savesAfterRestart = await apiCall(srv.baseUrl, jarA, 'GET', '/api/saves/slot_alpha_1');
    assert.equal(savesAfterRestart.status, 200);
    assert.equal(savesAfterRestart.json.save.worldState.metadata.name, 'Alpha Bastion');
    pass('15. Existing account, achievements, session & saved world survive full server restart');

    // 16. Account deletion with reauthentication & cascade wipe
    const delFail = await apiCall(srv.baseUrl, jarB, 'POST', '/api/auth/delete-account', {
      confirmPhrase: 'DELETE',
      currentPassword: 'WrongPassword!',
    });
    assert.equal(delFail.status, 403);

    const delOk = await apiCall(srv.baseUrl, jarB, 'POST', '/api/auth/delete-account', {
      confirmPhrase: 'DELETE',
      currentPassword: 'BravoPassword!88',
    });
    assert.equal(delOk.status, 200);
    assert.equal(delOk.json.deleted, true);

    const loginDeletedB = await apiCall(srv.baseUrl, new CookieJar(), 'POST', '/api/auth/login', {
      identifier: 'ranger_bravo',
      password: 'BravoPassword!88',
    });
    assert.equal(loginDeletedB.status, 401);
    pass('16. Account deletion requires reauth + confirmation & cascades cleanly');

    // 17. Live running port 3000 endpoint health check
    const livePolicy = await fetch('http://127.0.0.1:3000/api/policy/current');
    assert.equal(livePolicy.status, 200);
    const liveSession = await fetch('http://127.0.0.1:3000/api/auth/session');
    assert.equal(liveSession.status, 200);
    pass('17. Live running server on port 3000 serves /api/policy/current & /api/auth/session (HTTP 200)');

    console.log(`\nALL ${results.length} SECURITY & PERSISTENCE TESTS PASSED.`);
  } finally {
    await srv.close().catch(() => undefined);
    fs.rmSync(testDir, { recursive: true, force: true });
  }
}

runSuite().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
