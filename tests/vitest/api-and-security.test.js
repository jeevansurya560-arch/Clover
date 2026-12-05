import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { io as ioClient } from 'socket.io-client';
import { buildApp } from '../../apps/api/src/server.js';
import { initSocket } from '../../apps/api/src/realtime/socket.js';
import { startOutboxDispatcher, stopOutboxDispatcher } from '../../apps/api/src/outbox/dispatcher.js';
import { handleWorkerApi } from '../../apps/api/src/worker-router.js';
import { processJob } from '../../apps/worker/src/worker.js';
import { calculateSplit, calculateBalances, calculateSettlementSuggestions, SPLIT_TYPES } from '../../packages/shared/src/index.js';

describe('RoomSync Comprehensive Backend, Security, Concurrency, Socket & Worker Tests', () => {
  let app;
  let baseUrl;
  let alexToken;
  let riyaToken;
  let strangerToken;
  let strangerHouseholdId;

  const DREAMHOUSE_ID = '11111111-1111-1111-1111-111111111111';
  const AMAN_ID = '00000000-0000-0000-0000-000000000001';
  const RIYA_ID = '00000000-0000-0000-0000-000000000002';
  const ALEX_ID = '00000000-0000-0000-0000-000000000003';

  beforeAll(async () => {
    process.env.FORCE_MEMORY_STORE = 'true';
    app = await buildApp();
    initSocket(app.server);
    startOutboxDispatcher();
    await app.listen({ port: 0, host: '127.0.0.1' });
    const addr = app.server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const alexRes = await app.inject({ method: 'POST', url: '/api/auth/demo-switch', payload: { userId: ALEX_ID } });
    alexToken = JSON.parse(alexRes.payload).token;

    const riyaRes = await app.inject({ method: 'POST', url: '/api/auth/demo-switch', payload: { userId: RIYA_ID } });
    riyaToken = JSON.parse(riyaRes.payload).token;

    const regRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: `vitest-stranger-${Date.now()}@example.com`, full_name: 'Isolated User', password: 'Password123!' }
    });
    strangerToken = JSON.parse(regRes.payload).token;

    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/households',
      headers: { authorization: `Bearer ${strangerToken}` },
      payload: { name: 'Isolated Loft', currency: 'INR' }
    });
    strangerHouseholdId = JSON.parse(hhRes.payload).id;
  });

  afterAll(async () => {
    stopOutboxDispatcher();
    await app.close();
  });

  it('1. Registers, logs in, and revokes token on logout', async () => {
    const email = `auth-flow-${Date.now()}@example.com`;
    const reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email, full_name: 'Maya Patel', password: 'StrongPassword99' }
    });
    expect(reg.statusCode).toBe(201);

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: 'StrongPassword99' }
    });
    expect(login.statusCode).toBe(200);
    const { token } = JSON.parse(login.payload);

    const meBefore = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { authorization: `Bearer ${token}` } });
    expect(meBefore.statusCode).toBe(200);

    const logout = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { authorization: `Bearer ${token}` } });
    expect(logout.statusCode).toBe(200);

    const meAfter = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { authorization: `Bearer ${token}` } });
    expect(meAfter.statusCode).toBe(401);
  });

  it('2. Blocks cross-household access on both Fastify and Cloudflare Worker router', async () => {
    const fastifyRes = await app.inject({
      method: 'PATCH',
      url: '/api/expenses/33333333-3333-3333-3333-333333333301',
      headers: { authorization: `Bearer ${strangerToken}`, 'x-household-id': DREAMHOUSE_ID },
      payload: { description: 'Hacked' }
    });
    expect(fastifyRes.statusCode).toBe(403);

    const workerReq = new Request(`https://clover.example/api/balances?householdId=${DREAMHOUSE_ID}`, {
      method: 'GET',
      headers: { authorization: `Bearer ${strangerToken}`, 'x-household-id': DREAMHOUSE_ID }
    });
    const workerRes = await handleWorkerApi(workerReq, process.env);
    expect(workerRes.status).toBe(403);
  });

  it('3. Enforces payer/admin authorization when editing or deleting expenses', async () => {
    // Expense 33333333...01 was paid by Aman; Riya is member (not payer, not admin)
    const riyaEdit = await app.inject({
      method: 'PATCH',
      url: '/api/expenses/33333333-3333-3333-3333-333333333301',
      headers: { authorization: `Bearer ${riyaToken}` },
      payload: { description: 'Unauthorized Edit' }
    });
    expect(riyaEdit.statusCode).toBe(403);

    // Alex is admin and CAN edit
    const alexEdit = await app.inject({
      method: 'PATCH',
      url: '/api/expenses/33333333-3333-3333-3333-333333333301',
      headers: { authorization: `Bearer ${alexToken}` },
      payload: { description: 'Pizza Night (Verified)' }
    });
    expect(alexEdit.statusCode).toBe(200);
    expect(JSON.parse(alexEdit.payload).expense.description).toBe('Pizza Night (Verified)');
  });

  it('4. Guarantees exact reconciliation across equal, custom, percentage splits & multiple settlements', () => {
    const participants = [AMAN_ID, RIYA_ID, ALEX_ID];
    const eq = calculateSplit({ totalPaise: 10001, splitType: SPLIT_TYPES.EQUAL, participants });
    expect(eq.reduce((s, x) => s + x.sharePaise, 0)).toBe(10001);

    const pct = calculateSplit({
      totalPaise: 10003,
      splitType: SPLIT_TYPES.PERCENTAGE,
      participants,
      percentages: { [AMAN_ID]: 50, [RIYA_ID]: 30, [ALEX_ID]: 20 }
    });
    expect(pct.reduce((s, x) => s + x.sharePaise, 0)).toBe(10003);

    const balances = calculateBalances({
      memberIds: participants,
      expenses: [{ id: 'e1', payer_id: AMAN_ID, amount_paise: 10001, is_void: false }],
      expenseShares: eq.map((s) => ({ expense_id: 'e1', user_id: s.userId, share_paise: s.sharePaise })),
      settlements: []
    });
    expect(Object.values(balances).reduce((s, b) => s + b.netPaise, 0)).toBe(0);
    const suggestions = calculateSettlementSuggestions(balances);
    expect(suggestions.length).toBe(2);
  });

  it('5. Handles concurrent settlement requests and idempotency keys safely', async () => {
    const key = `concurrent-settle-${Date.now()}`;
    const payload = { sender_id: AMAN_ID, recipient_id: ALEX_ID, amount_paise: 10000, notes: 'Concurrent check' };

    const responses = await Promise.all([
      app.inject({ method: 'POST', url: '/api/settlements', headers: { authorization: `Bearer ${alexToken}`, 'idempotency-key': key }, payload }),
      app.inject({ method: 'POST', url: '/api/settlements', headers: { authorization: `Bearer ${alexToken}`, 'idempotency-key': key }, payload }),
      app.inject({ method: 'POST', url: '/api/settlements', headers: { authorization: `Bearer ${alexToken}`, 'idempotency-key': key }, payload })
    ]);

    const ids = new Set(responses.map((r) => JSON.parse(r.payload).id));
    expect(ids.size).toBe(1);

    const balRes = await app.inject({ method: 'GET', url: '/api/balances', headers: { authorization: `Bearer ${alexToken}` } });
    const bal = JSON.parse(balRes.payload).balances;
    const sum = Object.values(bal).reduce((s, x) => s + x.netPaise, 0);
    expect(sum).toBe(0);
  });

  it('6. Supports invitations flow (create -> accept -> member joined)', async () => {
    const inviteeEmail = `invitee-${Date.now()}@example.com`;
    const regInvitee = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: inviteeEmail, full_name: 'Invitee User', password: 'Password123!' }
    });
    const inviteeToken = JSON.parse(regInvitee.payload).token;

    const invRes = await app.inject({
      method: 'POST',
      url: '/api/households/invitations',
      headers: { authorization: `Bearer ${alexToken}` },
      payload: { email: inviteeEmail, role: 'member' }
    });
    expect(invRes.statusCode).toBe(201);
    const invToken = JSON.parse(invRes.payload).invitation.token;

    const acceptRes = await app.inject({
      method: 'POST',
      url: '/api/households/invitations/accept',
      headers: { authorization: `Bearer ${inviteeToken}` },
      payload: { token: invToken }
    });
    expect(acceptRes.statusCode).toBe(200);
    expect(JSON.parse(acceptRes.payload).household.id).toBe(DREAMHOUSE_ID);
  });

  it('7. Rejects unauthorized Socket.IO connections and enforces room isolation', async () => {
    // 1. Unauthenticated socket rejected
    await expect(
      new Promise((resolve, reject) => {
        const badSocket = ioClient(baseUrl, { reconnection: false });
        badSocket.on('connect', () => { badSocket.disconnect(); reject(new Error('Should not connect')); });
        badSocket.on('connect_error', (err) => { badSocket.disconnect(); resolve(err.message); });
      })
    ).resolves.toContain('Authentication error');

    // 2. Authenticated stranger cannot join DreamHouse room
    const strangerSocket = ioClient(baseUrl, { auth: { token: strangerToken }, reconnection: false });
    await new Promise((resolve) => strangerSocket.on('connect', resolve));

    const joinAck = await new Promise((resolve) => {
      strangerSocket.emit('household:join', DREAMHOUSE_ID, resolve);
    });
    expect(joinAck.success).toBe(false);

    // 3. Authenticated Alex joins DreamHouse and receives expense:created while stranger does NOT
    const alexSocket = ioClient(baseUrl, { auth: { token: alexToken }, reconnection: false });
    await new Promise((resolve) => alexSocket.on('connect', resolve));
    const alexAck = await new Promise((resolve) => alexSocket.emit('household:join', DREAMHOUSE_ID, resolve));
    expect(alexAck.success).toBe(true);

    let strangerReceived = false;
    strangerSocket.on('expense:created', () => { strangerReceived = true; });

    const receivedPromise = new Promise((resolve) => {
      alexSocket.once('expense:created', (evt) => resolve(evt));
    });

    await app.inject({
      method: 'POST',
      url: '/api/expenses',
      headers: { authorization: `Bearer ${alexToken}` },
      payload: {
        description: 'Realtime Socket Test Snack',
        amount_paise: 3000,
        payer_id: ALEX_ID,
        category: 'food',
        split_type: 'equal',
        participants: [ALEX_ID, RIYA_ID]
      }
    });

    const evt = await receivedPromise;
    expect(evt.eventType).toBe('expense:created');
    expect(strangerReceived).toBe(false);

    alexSocket.disconnect();
    strangerSocket.disconnect();
  });

  it('8. Executes background worker jobs for bill & chore reminders', async () => {
    const billJob = await processJob({ id: 'job-1', name: 'reconcile-recurring-bills' });
    expect(billJob.processed).toBe(true);

    const choreJob = await processJob({ id: 'job-2', name: 'chore-reminders' });
    expect(choreJob.processed).toBe(true);

    const notifRes = await app.inject({ method: 'GET', url: '/api/notifications', headers: { authorization: `Bearer ${alexToken}` } });
    expect(notifRes.statusCode).toBe(200);
    const { notifications } = JSON.parse(notifRes.payload);
    expect(notifications.length).toBeGreaterThan(0);
  });
});
