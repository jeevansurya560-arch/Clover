import pg from 'pg';
import { config } from '../config.js';

const { Pool, Client } = pg;

export let realPool = null;
export let isUsingPostgres = false;
let currentConnectionString = null;
let dbReachable = null; // null = untested, true = reachable, false = unreachable in dev/test

const TRANSIENT_OR_OFFLINE_CODES = new Set([
  'ENOTFOUND',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENETUNREACH'
]);

export function isOfflineDbError(err) {
  if (!err) return false;
  if (TRANSIENT_OR_OFFLINE_CODES.has(err.code)) return true;
  const msg = String(err.message || '');
  return (
    msg.includes('ENOTFOUND') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('timeout expired')
  );
}

export function canFallbackToMemory() {
  return process.env.NODE_ENV !== 'production' && process.env.STRICT_ENV !== 'true';
}

export function getCleanConnectionString(customUrl) {
  const targetUrl = (customUrl || process.env.DATABASE_URL || config.databaseUrl || '').trim();
  if (!targetUrl) return '';

  const isSupabaseOrSSL = targetUrl.includes('supabase.co') || targetUrl.includes('sslmode=require');
  return isSupabaseOrSSL
    ? targetUrl.replace(/([?&])sslmode=[^&]+(&|$)/, '$1').replace(/[?&]$/, '')
    : targetUrl;
}

export function initPool(customUrl) {
  const cleanConnectionString = getCleanConnectionString(customUrl);
  if (!cleanConnectionString) return null;

  const isSupabaseOrSSL = cleanConnectionString.includes('supabase.co') || cleanConnectionString.includes('sslmode=require');

  if (realPool && currentConnectionString === cleanConnectionString) {
    return realPool;
  }

  if (realPool) {
    try { realPool.end(); } catch {}
  }

  currentConnectionString = cleanConnectionString;
  dbReachable = null;

  try {
    realPool = new Pool({
      connectionString: cleanConnectionString,
      ssl: isSupabaseOrSSL ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 10000,
      max: 10
    });

    realPool.on('error', (err) => {
      console.warn('[Postgres Pool Warning]', err.message);
    });
  } catch (err) {
    console.warn('[Postgres Init] Real Postgres not configured:', err.message);
  }

  return realPool;
}

export function isDbKnownOffline() {
  if (process.env.FORCE_MEMORY_STORE === 'true' && canFallbackToMemory()) {
    return true;
  }
  return dbReachable === false && canFallbackToMemory();
}

export function markDbOffline(err) {
  if (canFallbackToMemory() && isOfflineDbError(err)) {
    dbReachable = false;
    isUsingPostgres = false;
    return true;
  }
  return false;
}

export async function query(sql, params = []) {
  if (isDbKnownOffline()) return null;

  const isWorker = typeof WebSocketPair !== 'undefined' || process.env.CLOUDFLARE_WORKER === 'true';
  const cleanConnectionString = getCleanConnectionString();
  if (!cleanConnectionString) return null;

  if (isWorker) {
    const isSupabaseOrSSL = cleanConnectionString.includes('supabase.co') || cleanConnectionString.includes('sslmode=require');
    const hostMatch = cleanConnectionString.match(/@([^:/]+)/);
    const dbHost = hostMatch ? hostMatch[1] : undefined;
    const client = new Client({
      connectionString: cleanConnectionString,
      ssl: isSupabaseOrSSL ? { rejectUnauthorized: false, servername: dbHost, expectedServerHostname: dbHost } : false,
      connectionTimeoutMillis: 5000
    });
    try {
      await client.connect();
      const res = await client.query(sql, params);
      dbReachable = true;
      isUsingPostgres = true;
      return res;
    } catch (err) {
      if (markDbOffline(err)) return null;
      throw err;
    } finally {
      try { await client.end(); } catch {}
    }
  } else {
    if (!realPool) initPool();
    if (!realPool) return null;
    try {
      const res = await realPool.query(sql, params);
      dbReachable = true;
      isUsingPostgres = true;
      return res;
    } catch (err) {
      if (markDbOffline(err)) return null;
      throw err;
    }
  }
}

export async function getClient() {
  if (isDbKnownOffline()) {
    const offlineErr = new Error('Database offline (using dev/test memory fallback)');
    offlineErr.code = 'ENOTFOUND';
    throw offlineErr;
  }

  const isWorker = typeof WebSocketPair !== 'undefined' || process.env.CLOUDFLARE_WORKER === 'true';
  const cleanConnectionString = getCleanConnectionString();
  if (!cleanConnectionString) throw new Error('No database connection string');

  if (isWorker) {
    const isSupabaseOrSSL = cleanConnectionString.includes('supabase.co') || cleanConnectionString.includes('sslmode=require');
    const hostMatch = cleanConnectionString.match(/@([^:/]+)/);
    const dbHost = hostMatch ? hostMatch[1] : undefined;
    const client = new Client({
      connectionString: cleanConnectionString,
      ssl: isSupabaseOrSSL ? { rejectUnauthorized: false, servername: dbHost, expectedServerHostname: dbHost } : false,
      connectionTimeoutMillis: 5000
    });
    try {
      await client.connect();
      dbReachable = true;
      isUsingPostgres = true;
    } catch (err) {
      markDbOffline(err);
      throw err;
    }
    client.release = async () => {
      try { await client.end(); } catch {}
    };
    return client;
  } else {
    if (!realPool) initPool();
    try {
      const client = await realPool.connect();
      dbReachable = true;
      isUsingPostgres = true;
      return client;
    } catch (err) {
      markDbOffline(err);
      throw err;
    }
  }
}

export const pool = {
  query: (sql, params) => query(sql, params),
  connect: () => getClient(),
  end: () => closeDatabase(),
  on: (event, handler) => {
    if (realPool) realPool.on(event, handler);
  }
};

// Initial initialization attempt
try {
  initPool();
} catch (err) {
  console.warn('[Postgres Init] Initial attempt failed:', err.message);
}

export async function closeDatabase() {
  if (realPool) {
    try {
      await realPool.end();
    } catch {}
    realPool = null;
  }
}

/**
 * Health check query
 */
export async function checkDatabaseHealth() {
  try {
    const res = await query('SELECT 1 as alive');
    if (res && res.rows && res.rows[0].alive === 1) {
      isUsingPostgres = true;
      return { status: 'healthy', driver: 'postgresql' };
    }
  } catch (err) {
    console.warn('[checkDatabaseHealth]', err.message);
  }
  return { status: 'fallback_ready', driver: 'in_memory_store' };
}
