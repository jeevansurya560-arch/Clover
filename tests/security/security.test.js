import assert from 'node:assert';
import test from 'node:test';
import { buildApp } from '../../apps/api/src/server.js';
import { handleWorkerApi } from '../../apps/api/src/worker-router.js';

test('Security & Multi-Tenant Household Isolation Tests', async (t) => {
  process.env.FORCE_MEMORY_STORE = 'true';
  const app = await buildApp();

  // Register stranger user with real password auth & create isolated Apartment 404
  const regRes = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      email: `stranger-${Date.now()}@example.com`,
      full_name: 'Stranger Danger',
      password: 'SecurePassword123!'
    }
  });
  assert.strictEqual(regRes.statusCode, 201);
  const { token: strangerToken } = JSON.parse(regRes.payload);

  const hhRes = await app.inject({
    method: 'POST',
    url: '/api/households',
    headers: { authorization: `Bearer ${strangerToken}` },
    payload: { name: 'Apartment 404', currency: 'INR' }
  });
  assert.strictEqual(hhRes.statusCode, 201);

  // Get Alex JWT
  const alexRes = await app.inject({
    method: 'POST',
    url: '/api/auth/demo-switch',
    payload: { userId: '00000000-0000-0000-0000-000000000003' }
  });
  const { token: alexToken } = JSON.parse(alexRes.payload);

  await t.test('1. Unauthenticated request without Bearer token is rejected (401)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/households/current',
      headers: { 'x-user-id': '00000000-0000-0000-0000-000000000003' }
    });
    assert.strictEqual(res.statusCode, 401);
  });

  await t.test('2. Raw UUID passed as Bearer token is rejected (401)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/households/current',
      headers: { authorization: 'Bearer 00000000-0000-0000-0000-000000000003' }
    });
    assert.strictEqual(res.statusCode, 401);
  });

  await t.test('3. Stranger cannot access DreamHouse expenses on Fastify API (403)', async () => {
    const dreamHouseId = '11111111-1111-1111-1111-111111111111';
    const res = await app.inject({
      method: 'GET',
      url: '/api/expenses',
      headers: {
        authorization: `Bearer ${strangerToken}`,
        'x-household-id': dreamHouseId
      }
    });
    assert.strictEqual(res.statusCode, 403);
    const body = JSON.parse(res.payload);
    assert(body.error.includes('isolation violation'));
  });

  await t.test('4. Stranger cannot access DreamHouse on Cloudflare Worker router (403)', async () => {
    const dreamHouseId = '11111111-1111-1111-1111-111111111111';
    const workerReq = new Request(`https://clover.example/api/expenses?householdId=${dreamHouseId}`, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${strangerToken}`,
        'x-household-id': dreamHouseId
      }
    });
    const workerRes = await handleWorkerApi(workerReq, process.env);
    assert.strictEqual(workerRes.status, 403);
  });

  await t.test('5. Stranger cannot access DreamHouse balances (403)', async () => {
    const dreamHouseId = '11111111-1111-1111-1111-111111111111';
    const res = await app.inject({
      method: 'GET',
      url: '/api/balances',
      headers: {
        authorization: `Bearer ${strangerToken}`,
        'x-household-id': dreamHouseId
      }
    });
    assert.strictEqual(res.statusCode, 403);
  });

  await t.test('6. Idempotency Key prevents duplicate expense submissions', async () => {
    const idempotencyKey = 'unique-key-test-' + Date.now();
    const payload = {
      description: 'Idempotency Grocery Test',
      amount_paise: 50000,
      payer_id: '00000000-0000-0000-0000-000000000003',
      category: 'groceries',
      split_type: 'equal',
      participants: ['00000000-0000-0000-0000-000000000003']
    };

    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/expenses',
      headers: { authorization: `Bearer ${alexToken}`, 'idempotency-key': idempotencyKey },
      payload
    });
    assert.strictEqual(firstRes.statusCode, 201);
    const firstBody = JSON.parse(firstRes.payload);

    const secondRes = await app.inject({
      method: 'POST',
      url: '/api/expenses',
      headers: { authorization: `Bearer ${alexToken}`, 'idempotency-key': idempotencyKey },
      payload
    });
    assert.strictEqual(secondRes.statusCode, 201);
    const secondBody = JSON.parse(secondRes.payload);
    assert.strictEqual(firstBody.id, secondBody.id);
  });

  await app.close();
});
