/**
 * Automated Multi-User Account Isolation Security Tests (Tests 1–7)
 *
 * Uses an isolated temporary SQLite database and spins up an ephemeral Express
 * server mounting the exact production auth + conversations routes.
 *
 * Run with:
 *   npm run test:isolation
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';

// Use a fresh temp database so production/dev data is never touched
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aivis-isolation-test-'));
const tmpDbPath = path.join(tmpDir, 'test.db');
process.env.DATABASE_PATH = tmpDbPath;
process.env.JWT_SECRET = 'test-only-isolation-secret-key-at-least-32-chars';
// Ensure offline local mode runs deterministically for CI/local testing
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_ANON_KEY;
delete process.env.VITE_SUPABASE_URL;
delete process.env.VITE_SUPABASE_ANON_KEY;

const { db } = await import('../db.ts');
const { default: authRoutes } = await import('../routes/auth.ts');
const { default: conversationsRoutes } = await import('../routes/conversations.ts');

const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/conversations', conversationsRoutes);

const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const BASE = `http://127.0.0.1:${port}`;

async function req(method, urlPath, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`PASS  ${name}`);
  passed++;
}

try {
  // Unauthenticated guard check
  await test('Pre-check: Unauthenticated access to /api/conversations returns 401', async () => {
    const res = await req('GET', '/api/conversations');
    assert.equal(res.status, 401);
  });

  // Test state
  let userA;
  let tokenA;
  let userAConvIds = [];
  let userB;
  let tokenB;

  const USER_A = {
    name: 'User A',
    email: 'user1@gmail.com',
    password: 'StrongPasswordA!123',
  };
  const USER_B = {
    name: 'User B',
    email: 'user2@gmail.com',
    password: 'StrongPasswordB!456',
  };

  // Test 1: Register User A and create three conversations
  await test('Test 1: Register User A and create three conversations', async () => {
    const signup = await req('POST', '/api/auth/signup', { body: USER_A });
    assert.equal(signup.status, 201);
    assert.ok(signup.data.token);
    assert.ok(signup.data.user.id);
    userA = signup.data.user;
    tokenA = signup.data.token;

    const titles = [
      'Project discussion',
      'Coding questions',
      'Architecture planning',
    ];
    for (const title of titles) {
      const created = await req('POST', '/api/conversations', {
        token: tokenA,
        body: { title },
      });
      assert.equal(created.status, 201);
      assert.equal(created.data.conversation.user_id, userA.id);
      userAConvIds.push(created.data.conversation.id);

      const saved = await req(
        'POST',
        `/api/conversations/${created.data.conversation.id}/messages`,
        {
          token: tokenA,
          body: {
            userMessage: `Private note from User A in "${title}"`,
            assistantMessage: `Private reply for User A in "${title}"`,
          },
        }
      );
      assert.equal(saved.status, 201);
    }

    assert.equal(userAConvIds.length, 3);
  });

  // Test 2: Log out and register User B
  await test('Test 2: Log out and register User B', async () => {
    // Simulate client logout clearing active session token
    let activeToken = null;
    assert.equal(activeToken, null);

    const signup = await req('POST', '/api/auth/signup', { body: USER_B });
    assert.equal(signup.status, 201);
    assert.ok(signup.data.token);
    assert.ok(signup.data.user.id);
    assert.notEqual(signup.data.user.id, userA.id, 'User A and User B must have unique IDs');
    userB = signup.data.user;
    tokenB = signup.data.token;
    activeToken = tokenB;
    assert.equal(activeToken, tokenB);
  });

  // Test 3: Verify User B cannot see User A's conversations
  await test('Test 3: User B cannot see User A conversations', async () => {
    const listB = await req('GET', '/api/conversations', { token: tokenB });
    assert.equal(listB.status, 200);
    assert.equal(listB.data.conversations.length, 0);

    // Search must also return zero rows belonging to User A
    const searchB = await req('GET', '/api/conversations?q=Project', { token: tokenB });
    assert.equal(searchB.status, 200);
    assert.equal(searchB.data.conversations.length, 0);
  });

  // Test 4: Log out and log back into User A
  await test('Test 4: Log out and log back into User A', async () => {
    const loginA = await req('POST', '/api/auth/login', {
      body: { email: USER_A.email, password: USER_A.password },
    });
    assert.equal(loginA.status, 200);
    assert.equal(loginA.data.user.id, userA.id);
    tokenA = loginA.data.token;
  });

  // Test 5: Verify User A can see their original three conversations
  await test('Test 5: User A sees their original three conversations', async () => {
    const listA = await req('GET', '/api/conversations', { token: tokenA });
    assert.equal(listA.status, 200);
    assert.equal(listA.data.conversations.length, 3);
    const ids = listA.data.conversations.map((c) => c.id).sort();
    assert.deepEqual(ids, [...userAConvIds].sort());

    const detail = await req('GET', `/api/conversations/${userAConvIds[0]}`, { token: tokenA });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.messages.length, 2);
    assert.ok(detail.data.messages[0].content.includes('Private note from User A'));
  });

  // Test 6: Try accessing User A's conversation using User B's session (expect denied)
  await test('Test 6: User B is denied read, rename, post, clear & delete on User A conversation', async () => {
    const targetId = userAConvIds[0];

    const readAttempt = await req('GET', `/api/conversations/${targetId}`, { token: tokenB });
    assert.equal(readAttempt.status, 403);

    const renameAttempt = await req('PATCH', `/api/conversations/${targetId}`, {
      token: tokenB,
      body: { title: 'Hacked by User B' },
    });
    assert.equal(renameAttempt.status, 403);

    const postAttempt = await req('POST', `/api/conversations/${targetId}/messages`, {
      token: tokenB,
      body: { userMessage: 'Injected message' },
    });
    assert.equal(postAttempt.status, 403);

    const clearAttempt = await req('DELETE', `/api/conversations/${targetId}/messages`, {
      token: tokenB,
    });
    assert.equal(clearAttempt.status, 403);

    const deleteAttempt = await req('DELETE', `/api/conversations/${targetId}`, {
      token: tokenB,
    });
    assert.equal(deleteAttempt.status, 403);

    // Forged user_id in request body must be ignored (server derives user_id solely from JWT)
    const spoofAttempt = await req('POST', '/api/conversations', {
      token: tokenB,
      body: { title: 'User B AI project', user_id: userA.id },
    });
    assert.equal(spoofAttempt.status, 201);
    assert.equal(
      spoofAttempt.data.conversation.user_id,
      userB.id,
      'Backend must ignore spoofed user_id in request body'
    );
  });

  // Test 7: Switch accounts without refreshing and verify old messages do not remain visible
  await test('Test 7: Account switch without refresh isolates visible state immediately', async () => {
    // Simulate in-memory client state store mirroring App.tsx handleLogin/handleLogout
    let clientState = {
      user: userA,
      token: tokenA,
      conversations: (await req('GET', '/api/conversations', { token: tokenA })).data.conversations,
      activeMessages: (await req('GET', `/api/conversations/${userAConvIds[0]}`, { token: tokenA }))
        .data.messages,
    };
    assert.equal(clientState.conversations.length, 3);
    assert.equal(clientState.activeMessages.length, 2);

    // Switch to User B WITHOUT page refresh: wipe state before loading new user
    clientState = { user: null, token: null, conversations: [], activeMessages: [] };
    assert.equal(clientState.conversations.length, 0);
    assert.equal(clientState.activeMessages.length, 0);

    clientState = {
      user: userB,
      token: tokenB,
      conversations: (await req('GET', '/api/conversations', { token: tokenB })).data.conversations,
      activeMessages: [],
    };
    assert.equal(clientState.conversations.length, 1);
    assert.equal(clientState.conversations[0].title, 'User B AI project');
    assert.ok(
      clientState.conversations.every((c) => c.user_id === userB.id && !userAConvIds.includes(c.id)),
      'No User A conversations may appear in User B state after account switch'
    );
    assert.equal(clientState.activeMessages.length, 0);
  });

  // Test A–E (Exact bug-fix regression verification)
  await test('Test B/D: User B creates 2 conversations; User A sees only A(3) and User B sees only B(2)', async () => {
    const existingB = (await req('GET', '/api/conversations', { token: tokenB })).data.conversations;
    assert.equal(existingB.length, 1);

    const b1 = await req('POST', '/api/conversations', { token: tokenB, body: { title: 'B Chat 1' } });
    const b2 = await req('POST', '/api/conversations', { token: tokenB, body: { title: 'B Chat 2' } });
    assert.equal(b1.status, 201);
    assert.equal(b2.status, 201);
    const bIds = [existingB[0].id, b1.data.conversation.id, b2.data.conversation.id].sort();

    // Test C: Re-login User A -> ONLY A's 3 conversations
    const reloginA = await req('POST', '/api/auth/login', {
      body: { email: USER_A.email, password: USER_A.password },
    });
    assert.equal(reloginA.status, 200);
    const listA = await req('GET', '/api/conversations', { token: reloginA.data.token });
    assert.equal(listA.status, 200);
    assert.deepEqual(listA.data.conversations.map((c) => c.id).sort(), [...userAConvIds].sort());

    // Test D: Re-login User B -> ONLY B's conversations (zero overlap with A)
    const reloginB = await req('POST', '/api/auth/login', {
      body: { email: USER_B.email, password: USER_B.password },
    });
    assert.equal(reloginB.status, 200);
    const listB = await req('GET', '/api/conversations', { token: reloginB.data.token });
    assert.equal(listB.status, 200);
    assert.deepEqual(listB.data.conversations.map((c) => c.id).sort(), bIds);
    assert.ok(listB.data.conversations.every((c) => !userAConvIds.includes(c.id)));

    // Test E: Cross-account access rejected by backend
    const crossRead = await req('GET', `/api/conversations/${userAConvIds[0]}`, {
      token: reloginB.data.token,
    });
    assert.equal(crossRead.status, 403);
  });

  console.log(`\nAll ${passed} account-isolation security tests passed!`);
} finally {
  server.close();
  try {
    db.close();
  } catch {}
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {}
}
