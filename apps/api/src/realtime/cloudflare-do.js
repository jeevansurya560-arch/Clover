/**
 * HouseholdRealtimeDO — Cloudflare Durable Object for Household Real-Time Coordination
 * Manages authenticated WebSocket connections for a single household room.
 */
export class HouseholdRealtimeDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sessions = new Map(); // socket -> { userId, householdId, connectedAt }
  }

  async fetch(request) {
    const url = new URL(request.url);

    // 1. Authenticated WebSocket Upgrade Endpoint (validated by Worker entrypoint)
    if (request.headers.get('Upgrade') === 'websocket') {
      const userId = request.headers.get('x-verified-user-id') || url.searchParams.get('userId');
      const householdId = request.headers.get('x-verified-household-id') || url.searchParams.get('householdId');

      if (!userId || !householdId) {
        return new Response('Unauthorized WebSocket upgrade', { status: 401 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      server.accept();
      this.sessions.set(server, { userId, householdId, connectedAt: new Date().toISOString() });

      server.send(JSON.stringify({
        type: 'connect',
        data: { status: 'connected', householdId, userId, timestamp: new Date().toISOString() }
      }));

      server.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ping') {
            server.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          } else if (msg.type === 'household:join') {
            server.send(JSON.stringify({ type: 'household:joined', householdId, status: 'active' }));
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      server.addEventListener('close', () => {
        this.sessions.delete(server);
      });

      server.addEventListener('error', () => {
        this.sessions.delete(server);
      });

      return new Response(null, { status: 101, webSocket: client });
    }

    // 2. Internal Event Broadcast
    if (request.method === 'POST' && url.pathname.endsWith('/broadcast')) {
      const body = await request.json();
      const eventType = body.eventType || body.event_type;
      const householdId = body.householdId || body.household_id;
      const message = JSON.stringify({
        id: body.id,
        type: eventType,
        eventType,
        data: body.payload,
        payload: body.payload,
        householdId,
        timestamp: body.timestamp || body.created_at || new Date().toISOString()
      });

      let delivered = 0;
      for (const [socket] of this.sessions.entries()) {
        try {
          socket.send(message);
          delivered++;
        } catch {
          this.sessions.delete(socket);
        }
      }

      return Response.json({ success: true, deliveredTo: delivered, totalSessions: this.sessions.size });
    }

    if (url.pathname.endsWith('/status')) {
      return Response.json({
        householdId: url.searchParams.get('householdId'),
        activeConnections: this.sessions.size,
        users: Array.from(this.sessions.values()).map((s) => s.userId)
      });
    }

    return new Response('Not found', { status: 404 });
  }
}
