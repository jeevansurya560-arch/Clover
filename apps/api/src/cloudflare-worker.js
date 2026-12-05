import { HouseholdRealtimeDO } from './realtime/cloudflare-do.js';
import { repository } from './database/repository.js';
import { initPool } from './database/db.js';
import { handleWorkerApi } from './worker-router.js';
import { verifyBearerToken } from './middleware/auth.js';

export { HouseholdRealtimeDO };

async function dispatchPendingOutboxToDO(env) {
  if (!env.HOUSEHOLD_REALTIME) return;
  const pendingEvents = await repository.getPendingOutbox();
  for (const event of pendingEvents) {
    const hId = event.household_id;
    const targetDO = env.HOUSEHOLD_REALTIME.get(env.HOUSEHOLD_REALTIME.idFromName(hId));
    await targetDO.fetch(new Request('http://internal/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: event.id,
        eventType: event.event_type,
        householdId: event.household_id,
        payload: event.payload,
        timestamp: event.created_at
      })
    }));
    await repository.markOutboxDelivered(event.id);
  }
}

export default {
  async fetch(request, env, ctx) {
    if (env) {
      for (const [key, val] of Object.entries(env)) {
        if (typeof val === 'string') {
          process.env[key] = val;
        }
      }
      if (env.DATABASE_URL) {
        initPool(env.DATABASE_URL);
      }
    }

    const url = new URL(request.url);

    // 1. Authenticated Real-time WebSocket Upgrades -> Household Durable Object
    if (url.pathname === '/realtime' || url.pathname.startsWith('/realtime/')) {
      const token = url.searchParams.get('token') || (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
      const householdId = url.searchParams.get('householdId');

      if (!token || !householdId) {
        return new Response('Unauthorized: token and householdId query params are required', { status: 401 });
      }

      const verified = await verifyBearerToken(token, env);
      if (!verified) {
        return new Response('Unauthorized: Invalid or expired token', { status: 401 });
      }

      const memberships = await repository.getUserMemberships(verified.user.id);
      const isMember = memberships.some((m) => m.household_id === householdId);
      if (!isMember) {
        return new Response('Forbidden: Not a member of this household', { status: 403 });
      }

      if (!env.HOUSEHOLD_REALTIME) {
        return new Response('Durable Objects binding HOUSEHOLD_REALTIME not configured', { status: 500 });
      }

      const headers = new Headers(request.headers);
      headers.set('x-verified-user-id', verified.user.id);
      headers.set('x-verified-household-id', householdId);
      const authedReq = new Request(request.url, { method: request.method, headers });

      const doId = env.HOUSEHOLD_REALTIME.idFromName(householdId);
      const doStub = env.HOUSEHOLD_REALTIME.get(doId);
      return doStub.fetch(authedReq);
    }

    // 2. Health & Telemetry Endpoint
    if (url.pathname === '/health') {
      return Response.json({
        status: 'ok',
        service: 'clover-cloudflare-worker',
        runtime: 'cloudflare-workers',
        timestamp: new Date().toISOString(),
        durableObjects: env.HOUSEHOLD_REALTIME ? 'active' : 'standby',
        assets: env.ASSETS ? 'active' : 'standby'
      });
    }

    // 3. API Routes Handling (/api/*)
    if (url.pathname.startsWith('/api/')) {
      try {
        const response = await handleWorkerApi(request, env);

        if (env.HOUSEHOLD_REALTIME && response.status >= 200 && response.status < 300 && request.method !== 'GET') {
          ctx.waitUntil(
            dispatchPendingOutboxToDO(env).catch((err) => {
              console.warn('[Outbox Worker DO Dispatch Error]', err.message);
            })
          );
        }

        return response;
      } catch (err) {
        return Response.json({ error: 'Worker API Error: ' + err.message }, { status: 500 });
      }
    }

    // 4. Static Frontend Assets
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Clover Cloudflare Worker Active', { status: 200 });
  },

  async scheduled(controller, env, ctx) {
    if (env) {
      for (const [key, val] of Object.entries(env)) {
        if (typeof val === 'string') {
          process.env[key] = val;
        }
      }
      if (env.DATABASE_URL) {
        initPool(env.DATABASE_URL);
      }
    }

    ctx.waitUntil((async () => {
      try {
        await repository.processRecurringAndDueBills();
        await repository.processDueChoreReminders();
        await dispatchPendingOutboxToDO(env);
        console.log(`[Clover Cron] Scheduled task complete (${controller.cron})`);
      } catch (err) {
        console.error('[Clover Cron Error]', err.message);
      }
    })());
  }
};
