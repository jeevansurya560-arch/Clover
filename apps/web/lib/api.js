import { useAppStore } from './store.js';

function getApiBase() {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined') {
    const { hostname, port, protocol } = window.location;
    if ((hostname === 'localhost' || hostname === '127.0.0.1') && /^300\d$/.test(port)) {
      return `${protocol}//${hostname}:4000`;
    }
    return '';
  }
  return 'http://localhost:4000';
}

export async function fetchApi(endpoint, { method = 'GET', body, headers = {}, token, householdId, idempotencyKey } = {}) {
  const apiBase = getApiBase();
  const state = typeof window !== 'undefined' ? useAppStore.getState() : null;
  const authToken = token || state?.token;
  const activeHouseholdId = householdId || state?.activeHouseholdId;

  const finalHeaders = {
    'Content-Type': 'application/json',
    ...headers
  };

  if (authToken) {
    finalHeaders['Authorization'] = `Bearer ${authToken}`;
  }
  if (activeHouseholdId) {
    finalHeaders['x-household-id'] = activeHouseholdId;
  }
  if (idempotencyKey) {
    finalHeaders['idempotency-key'] = idempotencyKey;
  }

  let res;
  try {
    res = await fetch(`${apiBase}${endpoint}`, {
      method,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error(
      `Cannot reach the RoomSync API server (${apiBase || window.location.origin}). Make sure the server is running and reload.`
    );
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && state && !endpoint.startsWith('/api/auth/login') && !endpoint.startsWith('/api/auth/register')) {
      state.clearSession();
    }
    const err = new Error(data.details?.join(', ') || data.error || `HTTP error ${res.status}`);
    err.status = res.status;
    err.details = data.details;
    throw err;
  }

  return data;
}
