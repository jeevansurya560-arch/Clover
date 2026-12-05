import { io } from 'socket.io-client';

const RAW_SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || '';

let socketInstance = null;
let currentSocketKey = null;

class CloudflareWebSocketAdapter {
  constructor(url) {
    this.url = url;
    this.listeners = new Map();
    this.ws = null;
    this.connected = false;
    this.reconnectTimer = null;
    this.closedManually = false;
    this.seenEventIds = new Set();
    this.connect();
  }

  connect() {
    if (this.closedManually) return;
    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        this.connected = true;
        this.emitListeners('connect', { status: 'connected' });
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.id) {
            if (this.seenEventIds.has(payload.id)) return;
            this.seenEventIds.add(payload.id);
            if (this.seenEventIds.size > 200) {
              const first = this.seenEventIds.values().next().value;
              this.seenEventIds.delete(first);
            }
          }
          const eventType = payload.type || payload.eventType || payload.event;
          const data = payload.data || payload.payload || payload;
          if (eventType) {
            this.emitListeners(eventType, data);
          }
        } catch {
          // Ignore malformed JSON frames
        }
      };

      this.ws.onclose = () => {
        this.connected = false;
        this.emitListeners('disconnect', {});
        if (!this.closedManually) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => this.connect(), 2000);
        }
      };

      this.ws.onerror = () => {};
    } catch {
      // Ignore initial connection errors
    }
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
    return this;
  }

  off(event, handler) {
    if (handler && this.listeners.has(event)) {
      this.listeners.get(event).delete(handler);
    }
    return this;
  }

  emit(event, data, ackCallback) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: event, data }));
      if (typeof ackCallback === 'function') ackCallback({ success: true });
    }
    return this;
  }

  disconnect() {
    this.closedManually = true;
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try { this.ws.close(); } catch {}
    }
  }

  emitListeners(event, data) {
    const handlers = this.listeners.get(event);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(data);
        } catch (err) {
          console.error(`[Realtime Handler Error: ${event}]`, err);
        }
      }
    }
  }
}

export function disconnectSocket() {
  if (socketInstance) {
    try {
      socketInstance.disconnect();
    } catch {}
    socketInstance = null;
    currentSocketKey = null;
  }
}

/**
 * Authenticated Real-Time Client Factory
 * Recreates the connection whenever token or householdId changes.
 */
export function getSocket({ token, householdId } = {}) {
  if (!token || !householdId) return null;

  const key = `${token.slice(-12)}:${householdId}`;
  if (socketInstance && currentSocketKey === key) {
    return socketInstance;
  }

  disconnectSocket();
  currentSocketKey = key;

  const isBrowser = typeof window !== 'undefined';
  const isLocalNextDev =
    isBrowser &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    (window.location.port === '3000' || window.location.port === '3001');
  const isLocalE2E =
    isBrowser &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port === '4173';

  const targetUrl =
    RAW_SOCKET_URL ||
    (isLocalNextDev
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : isLocalE2E
        ? `${window.location.protocol}//${window.location.host}`
        : isBrowser
          ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
          : 'http://localhost:4000');

  const isCloudflareWebSocket =
    targetUrl.startsWith('ws://') ||
    targetUrl.startsWith('wss://');

  if (isCloudflareWebSocket && isBrowser) {
    const wsUrl = `${targetUrl.replace(/^http/, 'ws')}/realtime?token=${encodeURIComponent(token)}&householdId=${encodeURIComponent(householdId)}`;
    socketInstance = new CloudflareWebSocketAdapter(wsUrl);
  } else {
    socketInstance = io(targetUrl || 'http://localhost:4000', {
      auth: { token },
      reconnectionAttempts: 10,
      reconnectionDelay: 1000
    });
  }

  return socketInstance;
}
