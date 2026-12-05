import crypto from 'node:crypto';
import {
  pool,
  query as dbQuery,
  isDbKnownOffline,
  markDbOffline,
  canFallbackToMemory,
  isOfflineDbError
} from './db.js';
import { memoryStore } from './memory-store.js';
import {
  calculateSplit,
  calculateBalances,
  calculateSettlementSuggestions,
  SPLIT_TYPES,
  EVENT_TYPES
} from '@roomsync/shared';

function safeUser(profile) {
  if (!profile) return null;
  const { password_hash, ...rest } = profile;
  return rest;
}

async function queryDb(sql, params = []) {
  if (isDbKnownOffline()) return null;
  try {
    return await dbQuery(sql, params);
  } catch (err) {
    if (markDbOffline(err)) return null;
    throw err;
  }
}

async function withTransaction(pgFn, memoryFn) {
  if (isDbKnownOffline()) {
    return await memoryFn();
  }

  let client;
  try {
    client = await pool.connect();
  } catch (err) {
    if (canFallbackToMemory() && isOfflineDbError(err)) {
      markDbOffline(err);
      return await memoryFn();
    }
    throw err;
  }

  try {
    await client.query('BEGIN');
    const result = await pgFn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    throw err;
  } finally {
    client.release();
  }
}

function advanceDate(baseDate, interval, customDays) {
  const d = new Date(baseDate || Date.now());
  if (Number.isNaN(d.getTime())) return new Date(Date.now() + 30 * 86400000).toISOString();
  switch (interval) {
    case 'daily':
      d.setDate(d.getDate() + 1);
      break;
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'biweekly':
      d.setDate(d.getDate() + 14);
      break;
    case 'custom':
      d.setDate(d.getDate() + Math.max(1, Number(customDays) || 30));
      break;
    case 'monthly':
    default:
      d.setMonth(d.getMonth() + 1);
      break;
  }
  return d.toISOString();
}

async function recordActivityPg(client, { householdId, actorId, eventType, description, entityType, entityId, metadata = null, outboxPayload = null }) {
  await client.query(
    `INSERT INTO household_events (household_id, actor_id, event_type, description, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [householdId, actorId || null, eventType, description, entityType, String(entityId), metadata ? JSON.stringify(metadata) : null]
  );
  if (outboxPayload !== false) {
    await client.query(
      `INSERT INTO outbox_events (household_id, event_type, payload, status)
       VALUES ($1, $2, $3, 'pending')`,
      [householdId, eventType, JSON.stringify(outboxPayload || { entityType, entityId })]
    );
  }
}

function recordActivityMem({ householdId, actorId, eventType, description, entityType, entityId, metadata = null, outboxPayload = null }) {
  memoryStore.household_events.unshift({
    id: crypto.randomUUID(),
    household_id: householdId,
    actor_id: actorId || null,
    event_type: eventType,
    description,
    entity_type: entityType,
    entity_id: String(entityId),
    metadata,
    created_at: new Date().toISOString()
  });
  if (outboxPayload !== false) {
    memoryStore.outbox_events.push({
      id: crypto.randomUUID(),
      household_id: householdId,
      event_type: eventType,
      payload: outboxPayload || { entityType, entityId },
      status: 'pending',
      created_at: new Date().toISOString()
    });
  }
}

async function notifyUsersPg(client, { householdId, userIds, type, title, message, entityType = null, entityId = null }) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  for (const uid of uniqueIds) {
    const res = await client.query(
      `INSERT INTO notifications (household_id, user_id, type, title, message, entity_type, entity_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [householdId, uid, type, title, message, entityType, entityId ? String(entityId) : null]
    );
    await client.query(
      `INSERT INTO outbox_events (household_id, event_type, payload, status)
       VALUES ($1, $2, $3, 'pending')`,
      [householdId, EVENT_TYPES.NOTIFICATION_CREATED, JSON.stringify({ notification: res.rows[0], userId: uid })]
    );
  }
}

function notifyUsersMem({ householdId, userIds, type, title, message, entityType = null, entityId = null }) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  for (const uid of uniqueIds) {
    const notif = {
      id: crypto.randomUUID(),
      household_id: householdId,
      user_id: uid,
      type,
      title,
      message,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString()
    };
    memoryStore.notifications.unshift(notif);
    memoryStore.outbox_events.push({
      id: crypto.randomUUID(),
      household_id: householdId,
      event_type: EVENT_TYPES.NOTIFICATION_CREATED,
      payload: { notification: notif, userId: uid },
      status: 'pending',
      created_at: new Date().toISOString()
    });
  }
}

export const repository = {
  // ==========================================
  // Profiles, Auth & Sessions
  // ==========================================
  async getProfile(userId) {
    const res = await queryDb('SELECT id, email, full_name, avatar_url, created_at, updated_at FROM profiles WHERE id = $1', [userId]);
    if (res) return safeUser(res.rows[0] || null);
    return safeUser(memoryStore.profiles.find((p) => p.id === userId) || null);
  },

  async getProfileByEmail(email) {
    const res = await queryDb('SELECT id, email, full_name, avatar_url, created_at FROM profiles WHERE LOWER(email) = LOWER($1)', [email]);
    if (res) return safeUser(res.rows[0] || null);
    return safeUser(memoryStore.profiles.find((p) => p.email.toLowerCase() === email.toLowerCase()) || null);
  },

  async getProfileWithAuthByEmail(email) {
    const res = await queryDb('SELECT * FROM profiles WHERE LOWER(email) = LOWER($1)', [email]);
    if (res) return res.rows[0] || null;
    return memoryStore.profiles.find((p) => p.email.toLowerCase() === email.toLowerCase()) || null;
  },

  async createProfile({ id, email, full_name, avatar_url = null, password_hash = null }) {
    const finalId = id || crypto.randomUUID();
    const res = await queryDb(
      `INSERT INTO profiles (id, email, full_name, avatar_url, password_hash)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url)
       RETURNING id, email, full_name, avatar_url, created_at`,
      [finalId, email.toLowerCase(), full_name, avatar_url, password_hash]
    );
    if (res && res.rows[0]) return res.rows[0];

    const existing = memoryStore.profiles.find((p) => p.id === finalId || p.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      if (password_hash && !existing.password_hash) existing.password_hash = password_hash;
      return safeUser(existing);
    }
    const newP = {
      id: finalId,
      email: email.toLowerCase(),
      full_name,
      avatar_url: avatar_url || `avatar-${full_name.split(' ')[0].toLowerCase()}`,
      password_hash,
      created_at: new Date().toISOString()
    };
    memoryStore.profiles.push(newP);
    return safeUser(newP);
  },

  async getAllProfiles() {
    const res = await queryDb('SELECT id, email, full_name, avatar_url, created_at FROM profiles ORDER BY full_name ASC');
    if (res) return res.rows;
    return memoryStore.profiles.map(safeUser);
  },

  async createSession({ userId, tokenJti, expiresAt }) {
    const res = await queryDb(
      `INSERT INTO user_sessions (user_id, token_jti, expires_at) VALUES ($1, $2, $3) RETURNING *`,
      [userId, tokenJti, expiresAt]
    );
    if (res && res.rows[0]) return res.rows[0];
    const sess = { id: crypto.randomUUID(), user_id: userId, token_jti: tokenJti, expires_at: expiresAt, revoked_at: null, created_at: new Date().toISOString() };
    memoryStore.user_sessions.push(sess);
    return sess;
  },

  async revokeSession(tokenJti) {
    if (!tokenJti) return;
    await queryDb(`UPDATE user_sessions SET revoked_at = NOW() WHERE token_jti = $1`, [tokenJti]);
    const s = memoryStore.user_sessions.find((x) => x.token_jti === tokenJti);
    if (s) s.revoked_at = new Date().toISOString();
    else memoryStore.user_sessions.push({ id: crypto.randomUUID(), user_id: 'revoked', token_jti: tokenJti, expires_at: new Date().toISOString(), revoked_at: new Date().toISOString() });
  },

  async isSessionRevoked(tokenJti) {
    if (!tokenJti) return false;
    const res = await queryDb(`SELECT revoked_at FROM user_sessions WHERE token_jti = $1`, [tokenJti]);
    if (res) return Boolean(res.rows[0]?.revoked_at);
    const s = memoryStore.user_sessions.find((x) => x.token_jti === tokenJti);
    return Boolean(s?.revoked_at);
  },

  // ==========================================
  // Households, Memberships & Invitations
  // ==========================================
  async getHousehold(householdId) {
    const res = await queryDb('SELECT * FROM households WHERE id = $1', [householdId]);
    if (res) return res.rows[0] || null;
    return memoryStore.households.find((h) => h.id === householdId) || null;
  },

  async getHouseholdMembers(householdId) {
    const res = await queryDb(
      `SELECT m.id, m.household_id, m.user_id, m.role, m.status, m.joined_at,
              p.email, p.full_name, p.avatar_url
       FROM memberships m
       JOIN profiles p ON m.user_id = p.id
       WHERE m.household_id = $1 AND m.status = 'active'
       ORDER BY m.joined_at ASC`,
      [householdId]
    );
    if (res) return res.rows;

    return memoryStore.memberships
      .filter((m) => m.household_id === householdId && m.status === 'active')
      .map((m) => {
        const profile = memoryStore.profiles.find((p) => p.id === m.user_id) || {};
        return { ...m, email: profile.email, full_name: profile.full_name, avatar_url: profile.avatar_url };
      });
  },

  async getUserMemberships(userId) {
    const res = await queryDb(
      `SELECT m.id, m.household_id, m.user_id, m.role, m.status, m.joined_at,
              h.name as household_name, h.currency, h.join_code
       FROM memberships m
       JOIN households h ON m.household_id = h.id
       WHERE m.user_id = $1 AND m.status = 'active'
       ORDER BY m.joined_at ASC`,
      [userId]
    );
    if (res) return res.rows;

    return memoryStore.memberships
      .filter((m) => m.user_id === userId && m.status === 'active')
      .map((m) => {
        const hh = memoryStore.households.find((h) => h.id === m.household_id) || {};
        return { ...m, household_name: hh.name, currency: hh.currency, join_code: hh.join_code };
      });
  },

  async createHousehold({ name, currency = 'INR', userId }) {
    return withTransaction(
      async (client) => {
        const hhId = crypto.randomUUID();
        const joinCode = 'SYNC-' + crypto.randomBytes(3).toString('hex').toUpperCase();
        const hhRes = await client.query(
          `INSERT INTO households (id, name, currency, join_code, created_by)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [hhId, name.trim(), currency, joinCode, userId]
        );
        const household = hhRes.rows[0];
        await client.query(
          `INSERT INTO memberships (household_id, user_id, role, status) VALUES ($1, $2, 'admin', 'active')`,
          [hhId, userId]
        );
        await client.query(
          `INSERT INTO shopping_lists (household_id, name, created_by) VALUES ($1, 'General Groceries', $2)`,
          [hhId, userId]
        );
        await recordActivityPg(client, {
          householdId: hhId,
          actorId: userId,
          eventType: EVENT_TYPES.HOUSEHOLD_UPDATED,
          description: `Created household "${household.name}"`,
          entityType: 'household',
          entityId: hhId,
          outboxPayload: { household }
        });
        return household;
      },
      async () => {
        const hhId = crypto.randomUUID();
        const joinCode = 'SYNC-' + crypto.randomBytes(3).toString('hex').toUpperCase();
        const newHousehold = { id: hhId, name: name.trim(), currency, join_code: joinCode, created_by: userId, created_at: new Date().toISOString() };
        memoryStore.households.push(newHousehold);
        memoryStore.memberships.push({ id: crypto.randomUUID(), household_id: hhId, user_id: userId, role: 'admin', status: 'active', joined_at: new Date().toISOString() });
        memoryStore.shopping_lists.push({ id: crypto.randomUUID(), household_id: hhId, name: 'General Groceries', created_by: userId, is_archived: false, created_at: new Date().toISOString() });
        recordActivityMem({
          householdId: hhId,
          actorId: userId,
          eventType: EVENT_TYPES.HOUSEHOLD_UPDATED,
          description: `Created household "${newHousehold.name}"`,
          entityType: 'household',
          entityId: hhId,
          outboxPayload: { household: newHousehold }
        });
        return newHousehold;
      }
    );
  },

  async joinHousehold({ joinCode, userId }) {
    return withTransaction(
      async (client) => {
        const hhRes = await client.query('SELECT * FROM households WHERE UPPER(join_code) = UPPER($1)', [joinCode.trim()]);
        if (!hhRes.rows[0]) throw new Error('Invalid household invitation code');
        const hh = hhRes.rows[0];
        await client.query(
          `INSERT INTO memberships (household_id, user_id, role, status)
           VALUES ($1, $2, 'member', 'active')
           ON CONFLICT (household_id, user_id) DO UPDATE SET status = 'active'`,
          [hh.id, userId]
        );
        const user = await this.getProfile(userId);
        const members = await client.query(`SELECT user_id FROM memberships WHERE household_id = $1 AND status = 'active' AND user_id <> $2`, [hh.id, userId]);
        await recordActivityPg(client, {
          householdId: hh.id,
          actorId: userId,
          eventType: EVENT_TYPES.MEMBER_JOINED,
          description: `${user?.full_name || 'A new roommate'} joined ${hh.name}`,
          entityType: 'household',
          entityId: hh.id,
          outboxPayload: { householdId: hh.id, userId, user }
        });
        await notifyUsersPg(client, {
          householdId: hh.id,
          userIds: members.rows.map((r) => r.user_id),
          type: 'member_joined',
          title: 'New Roommate Joined',
          message: `${user?.full_name || 'Someone'} joined ${hh.name}.`,
          entityType: 'household',
          entityId: hh.id
        });
        return hh;
      },
      async () => {
        const hh = memoryStore.households.find((h) => h.join_code.toUpperCase() === joinCode.trim().toUpperCase());
        if (!hh) throw new Error('Invalid household invitation code');
        const existing = memoryStore.memberships.find((m) => m.household_id === hh.id && m.user_id === userId);
        if (existing) existing.status = 'active';
        else memoryStore.memberships.push({ id: crypto.randomUUID(), household_id: hh.id, user_id: userId, role: 'member', status: 'active', joined_at: new Date().toISOString() });

        const user = await this.getProfile(userId);
        const otherMemberIds = memoryStore.memberships.filter((m) => m.household_id === hh.id && m.status === 'active' && m.user_id !== userId).map((m) => m.user_id);
        recordActivityMem({
          householdId: hh.id,
          actorId: userId,
          eventType: EVENT_TYPES.MEMBER_JOINED,
          description: `${user?.full_name || 'A new roommate'} joined ${hh.name}`,
          entityType: 'household',
          entityId: hh.id,
          outboxPayload: { householdId: hh.id, userId, user }
        });
        notifyUsersMem({
          householdId: hh.id,
          userIds: otherMemberIds,
          type: 'member_joined',
          title: 'New Roommate Joined',
          message: `${user?.full_name || 'Someone'} joined ${hh.name}.`,
          entityType: 'household',
          entityId: hh.id
        });
        return hh;
      }
    );
  },

  async createInvitation({ householdId, inviterId, email, role = 'member' }) {
    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
    const normalizedEmail = email.trim().toLowerCase();

    return withTransaction(
      async (client) => {
        const res = await client.query(
          `INSERT INTO invitations (household_id, inviter_id, email, role, token, expires_at, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING *`,
          [householdId, inviterId, normalizedEmail, role, token, expiresAt]
        );
        const inv = res.rows[0];
        const hh = await this.getHousehold(householdId);
        const invitee = await this.getProfileByEmail(normalizedEmail);
        if (invitee) {
          await notifyUsersPg(client, {
            householdId,
            userIds: [invitee.id],
            type: 'household_invitation',
            title: `Invitation to ${hh?.name || 'Household'}`,
            message: `You have been invited to join ${hh?.name || 'a household'} as ${role}.`,
            entityType: 'invitation',
            entityId: inv.id
          });
        }
        await recordActivityPg(client, {
          householdId,
          actorId: inviterId,
          eventType: EVENT_TYPES.MEMBER_INVITED,
          description: `Invited ${normalizedEmail} to ${hh?.name || 'household'}`,
          entityType: 'invitation',
          entityId: inv.id,
          outboxPayload: { invitation: inv }
        });
        return inv;
      },
      async () => {
        const inv = {
          id: crypto.randomUUID(),
          household_id: householdId,
          inviter_id: inviterId,
          email: normalizedEmail,
          role,
          token,
          expires_at: expiresAt,
          status: 'pending',
          accepted_at: null,
          created_at: new Date().toISOString()
        };
        memoryStore.invitations.unshift(inv);
        const hh = await this.getHousehold(householdId);
        const invitee = await this.getProfileByEmail(normalizedEmail);
        if (invitee) {
          notifyUsersMem({
            householdId,
            userIds: [invitee.id],
            type: 'household_invitation',
            title: `Invitation to ${hh?.name || 'Household'}`,
            message: `You have been invited to join ${hh?.name || 'a household'} as ${role}.`,
            entityType: 'invitation',
            entityId: inv.id
          });
        }
        recordActivityMem({
          householdId,
          actorId: inviterId,
          eventType: EVENT_TYPES.MEMBER_INVITED,
          description: `Invited ${normalizedEmail} to ${hh?.name || 'household'}`,
          entityType: 'invitation',
          entityId: inv.id,
          outboxPayload: { invitation: inv }
        });
        return inv;
      }
    );
  },

  async getHouseholdInvitations(householdId) {
    const res = await queryDb(
      `SELECT i.*, p.full_name as inviter_name
       FROM invitations i
       LEFT JOIN profiles p ON i.inviter_id = p.id
       WHERE i.household_id = $1
       ORDER BY i.created_at DESC`,
      [householdId]
    );
    if (res) return res.rows;
    return memoryStore.invitations
      .filter((i) => i.household_id === householdId)
      .map((i) => ({ ...i, inviter_name: memoryStore.profiles.find((p) => p.id === i.inviter_id)?.full_name }));
  },

  async getPendingInvitationsForEmail(email) {
    const res = await queryDb(
      `SELECT i.*, h.name as household_name, p.full_name as inviter_name
       FROM invitations i
       JOIN households h ON i.household_id = h.id
       LEFT JOIN profiles p ON i.inviter_id = p.id
       WHERE LOWER(i.email) = LOWER($1) AND i.status = 'pending' AND i.expires_at > NOW()
       ORDER BY i.created_at DESC`,
      [email]
    );
    if (res) return res.rows;
    const nowMs = Date.now();
    return memoryStore.invitations
      .filter((i) => i.email.toLowerCase() === email.toLowerCase() && i.status === 'pending' && new Date(i.expires_at).getTime() > nowMs)
      .map((i) => ({
        ...i,
        household_name: memoryStore.households.find((h) => h.id === i.household_id)?.name,
        inviter_name: memoryStore.profiles.find((p) => p.id === i.inviter_id)?.full_name
      }));
  },

  async acceptInvitation({ token, userId, userEmail }) {
    return withTransaction(
      async (client) => {
        const invRes = await client.query(`SELECT * FROM invitations WHERE token = $1 FOR UPDATE`, [token]);
        const inv = invRes.rows[0];
        if (!inv) throw new Error('Invitation not found');
        if (inv.status !== 'pending') throw new Error(`Invitation is already ${inv.status}`);
        if (new Date(inv.expires_at) <= new Date()) {
          await client.query(`UPDATE invitations SET status = 'expired' WHERE id = $1`, [inv.id]);
          throw new Error('Invitation has expired');
        }
        if (inv.email.toLowerCase() !== userEmail.toLowerCase()) {
          throw new Error('Forbidden: This invitation was issued to a different email address');
        }
        await client.query(
          `INSERT INTO memberships (household_id, user_id, role, status)
           VALUES ($1, $2, $3, 'active')
           ON CONFLICT (household_id, user_id) DO UPDATE SET status = 'active', role = EXCLUDED.role`,
          [inv.household_id, userId, inv.role]
        );
        await client.query(`UPDATE invitations SET status = 'accepted', accepted_at = NOW() WHERE id = $1`, [inv.id]);
        const hh = await this.getHousehold(inv.household_id);
        const user = await this.getProfile(userId);
        await recordActivityPg(client, {
          householdId: inv.household_id,
          actorId: userId,
          eventType: EVENT_TYPES.MEMBER_JOINED,
          description: `${user?.full_name || userEmail} accepted invite to ${hh?.name || 'household'}`,
          entityType: 'household',
          entityId: inv.household_id,
          outboxPayload: { householdId: inv.household_id, userId, user }
        });
        return hh;
      },
      async () => {
        const inv = memoryStore.invitations.find((i) => i.token === token);
        if (!inv) throw new Error('Invitation not found');
        if (inv.status !== 'pending') throw new Error(`Invitation is already ${inv.status}`);
        if (new Date(inv.expires_at).getTime() <= Date.now()) {
          inv.status = 'expired';
          throw new Error('Invitation has expired');
        }
        if (inv.email.toLowerCase() !== userEmail.toLowerCase()) {
          throw new Error('Forbidden: This invitation was issued to a different email address');
        }
        const existing = memoryStore.memberships.find((m) => m.household_id === inv.household_id && m.user_id === userId);
        if (existing) {
          existing.status = 'active';
          existing.role = inv.role;
        } else {
          memoryStore.memberships.push({ id: crypto.randomUUID(), household_id: inv.household_id, user_id: userId, role: inv.role, status: 'active', joined_at: new Date().toISOString() });
        }
        inv.status = 'accepted';
        inv.accepted_at = new Date().toISOString();
        const hh = await this.getHousehold(inv.household_id);
        const user = await this.getProfile(userId);
        recordActivityMem({
          householdId: inv.household_id,
          actorId: userId,
          eventType: EVENT_TYPES.MEMBER_JOINED,
          description: `${user?.full_name || userEmail} accepted invite to ${hh?.name || 'household'}`,
          entityType: 'household',
          entityId: inv.household_id,
          outboxPayload: { householdId: inv.household_id, userId, user }
        });
        return hh;
      }
    );
  },

  async revokeInvitation({ invitationId, householdId }) {
    const res = await queryDb(
      `UPDATE invitations SET status = 'revoked' WHERE id = $1 AND household_id = $2 AND status = 'pending' RETURNING *`,
      [invitationId, householdId]
    );
    if (res) {
      if (!res.rows[0]) throw new Error('Pending invitation not found');
      return res.rows[0];
    }
    const inv = memoryStore.invitations.find((i) => i.id === invitationId && i.household_id === householdId && i.status === 'pending');
    if (!inv) throw new Error('Pending invitation not found');
    inv.status = 'revoked';
    return inv;
  },

  async updateMemberRole({ householdId, targetUserId, role }) {
    if (!['admin', 'member'].includes(role)) throw new Error('Invalid role');
    return withTransaction(
      async (client) => {
        if (role !== 'admin') {
          const adminsRes = await client.query(
            `SELECT user_id FROM memberships WHERE household_id = $1 AND role = 'admin' AND status = 'active'`,
            [householdId]
          );
          if (adminsRes.rows.length <= 1 && adminsRes.rows[0]?.user_id === targetUserId) {
            throw new Error('Cannot demote the last remaining household admin');
          }
        }
        const res = await client.query(
          `UPDATE memberships SET role = $1 WHERE household_id = $2 AND user_id = $3 AND status = 'active' RETURNING *`,
          [role, householdId, targetUserId]
        );
        if (!res.rows[0]) throw new Error('Member not found');
        return res.rows[0];
      },
      async () => {
        const admins = memoryStore.memberships.filter((m) => m.household_id === householdId && m.role === 'admin' && m.status === 'active');
        if (role !== 'admin' && admins.length <= 1 && admins[0]?.user_id === targetUserId) {
          throw new Error('Cannot demote the last remaining household admin');
        }
        const mem = memoryStore.memberships.find((m) => m.household_id === householdId && m.user_id === targetUserId && m.status === 'active');
        if (!mem) throw new Error('Member not found');
        mem.role = role;
        return mem;
      }
    );
  },

  async removeHouseholdMember({ householdId, targetUserId, actorId }) {
    return withTransaction(
      async (client) => {
        const adminsRes = await client.query(
          `SELECT user_id FROM memberships WHERE household_id = $1 AND role = 'admin' AND status = 'active'`,
          [householdId]
        );
        if (adminsRes.rows.length <= 1 && adminsRes.rows[0]?.user_id === targetUserId) {
          throw new Error('Cannot remove the last remaining household admin');
        }
        const res = await client.query(
          `UPDATE memberships SET status = 'inactive' WHERE household_id = $1 AND user_id = $2 AND status = 'active' RETURNING *`,
          [householdId, targetUserId]
        );
        if (!res.rows[0]) throw new Error('Active member not found');
        const target = await this.getProfile(targetUserId);
        await recordActivityPg(client, {
          householdId,
          actorId,
          eventType: EVENT_TYPES.MEMBER_REMOVED,
          description: `${target?.full_name || 'Member'} left the household`,
          entityType: 'membership',
          entityId: res.rows[0].id,
          outboxPayload: { householdId, userId: targetUserId }
        });
        return res.rows[0];
      },
      async () => {
        const admins = memoryStore.memberships.filter((m) => m.household_id === householdId && m.role === 'admin' && m.status === 'active');
        if (admins.length <= 1 && admins[0]?.user_id === targetUserId) {
          throw new Error('Cannot remove the last remaining household admin');
        }
        const mem = memoryStore.memberships.find((m) => m.household_id === householdId && m.user_id === targetUserId && m.status === 'active');
        if (!mem) throw new Error('Active member not found');
        mem.status = 'inactive';
        const target = await this.getProfile(targetUserId);
        recordActivityMem({
          householdId,
          actorId,
          eventType: EVENT_TYPES.MEMBER_REMOVED,
          description: `${target?.full_name || 'Member'} left the household`,
          entityType: 'membership',
          entityId: mem.id,
          outboxPayload: { householdId, userId: targetUserId }
        });
        return mem;
      }
    );
  },

  // ==========================================
  // Expenses & Authoritative Balances
  // ==========================================
  async getExpenses(householdId, { category, payerId, isVoid = false } = {}) {
    let sql = `
      SELECT e.id, e.household_id, e.payer_id, e.amount_paise::text as amount_paise_str,
             e.amount_paise, e.description, e.category, e.split_type, e.expense_date,
             e.idempotency_key, e.version, e.is_void, e.created_at,
             p.full_name as payer_name, p.avatar_url as payer_avatar
      FROM expenses e
      JOIN profiles p ON e.payer_id = p.id
      WHERE e.household_id = $1 AND e.is_void = $2
    `;
    const params = [householdId, isVoid];
    if (category && category !== 'all') {
      params.push(category);
      sql += ` AND e.category = $${params.length}`;
    }
    if (payerId) {
      params.push(payerId);
      sql += ` AND e.payer_id = $${params.length}`;
    }
    sql += ` ORDER BY e.expense_date DESC`;

    const res = await queryDb(sql, params);
    if (res) {
      const expenses = res.rows.map((r) => ({ ...r, amount_paise: Number(r.amount_paise) }));
      for (const exp of expenses) {
        const sharesRes = await queryDb(
          `SELECT s.id, s.expense_id, s.user_id, s.share_paise,
                  p.full_name as user_name, p.avatar_url
           FROM expense_shares s
           JOIN profiles p ON s.user_id = p.id
           WHERE s.expense_id = $1`,
          [exp.id]
        );
        exp.shares = sharesRes ? sharesRes.rows.map((s) => ({ ...s, share_paise: Number(s.share_paise) })) : [];
      }
      return expenses;
    }

    let exps = memoryStore.expenses.filter((e) => e.household_id === householdId && e.is_void === isVoid);
    if (category && category !== 'all') exps = exps.filter((e) => e.category === category);
    if (payerId) exps = exps.filter((e) => e.payer_id === payerId);
    return exps
      .map((e) => {
        const payer = memoryStore.profiles.find((p) => p.id === e.payer_id) || {};
        const shares = memoryStore.expense_shares
          .filter((s) => s.expense_id === e.id)
          .map((s) => {
            const u = memoryStore.profiles.find((p) => p.id === s.user_id) || {};
            return { ...s, user_name: u.full_name, avatar_url: u.avatar_url };
          });
        return { ...e, payer_name: payer.full_name, payer_avatar: payer.avatar_url, shares };
      })
      .sort((a, b) => new Date(b.expense_date) - new Date(a.expense_date));
  },

  async createExpense({
    householdId,
    payerId,
    amountPaise,
    description,
    category = 'groceries',
    splitType = SPLIT_TYPES.EQUAL,
    participants = [],
    customAmounts = {},
    percentages = {},
    weights = {},
    expenseDate = null,
    idempotencyKey = null
  }) {
    const members = await this.getHouseholdMembers(householdId);
    const memberSet = new Set(members.map((m) => m.user_id));
    if (!memberSet.has(payerId)) {
      throw new Error('Payer must be an active member of this household');
    }
    for (const pid of participants) {
      if (!memberSet.has(pid)) {
        throw new Error('All split participants must be active members of this household');
      }
    }

    const calculatedShares = calculateSplit({
      totalPaise: amountPaise,
      splitType,
      participants,
      customAmounts,
      percentages,
      weights
    });

    return withTransaction(
      async (client) => {
        if (idempotencyKey) {
          const existing = await client.query('SELECT * FROM expenses WHERE idempotency_key = $1', [idempotencyKey]);
          if (existing.rows[0]) {
            const exp = existing.rows[0];
            if (exp.household_id !== householdId) throw new Error('Idempotency key belongs to another household');
            const sharesRes = await client.query('SELECT * FROM expense_shares WHERE expense_id = $1', [exp.id]);
            return { ...exp, amount_paise: Number(exp.amount_paise), shares: sharesRes.rows.map((s) => ({ ...s, share_paise: Number(s.share_paise), sharePaise: Number(s.share_paise), userId: s.user_id })) };
          }
        }

        const expId = crypto.randomUUID();
        const expRes = await client.query(
          `INSERT INTO expenses (id, household_id, payer_id, amount_paise, description, category, split_type, expense_date, idempotency_key)
           VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, NOW()), $9)
           RETURNING *`,
          [expId, householdId, payerId, amountPaise, description.trim(), category, splitType, expenseDate, idempotencyKey]
        );
        const exp = expRes.rows[0];

        for (const s of calculatedShares) {
          await client.query(`INSERT INTO expense_shares (expense_id, user_id, share_paise) VALUES ($1, $2, $3)`, [expId, s.userId, s.sharePaise]);
        }

        const payer = await this.getProfile(payerId);
        await recordActivityPg(client, {
          householdId,
          actorId: payerId,
          eventType: EVENT_TYPES.EXPENSE_CREATED,
          description: `${payer?.full_name || 'Someone'} added ₹${(amountPaise / 100).toLocaleString('en-IN')} expense (${description.trim()})`,
          entityType: 'expense',
          entityId: expId,
          metadata: { amountPaise, description: description.trim(), category },
          outboxPayload: { expense: { ...exp, amount_paise: Number(exp.amount_paise) }, shares: calculatedShares }
        });

        await notifyUsersPg(client, {
          householdId,
          userIds: participants.filter((id) => id !== payerId),
          type: 'expense_added',
          title: 'New Shared Expense',
          message: `${payer?.full_name || 'A roommate'} added "${description.trim()}" (₹${(amountPaise / 100).toLocaleString('en-IN')}).`,
          entityType: 'expense',
          entityId: expId
        });

        return { ...exp, amount_paise: Number(exp.amount_paise), shares: calculatedShares };
      },
      async () => {
        if (idempotencyKey) {
          const existing = memoryStore.expenses.find((e) => e.idempotency_key === idempotencyKey);
          if (existing) {
            if (existing.household_id !== householdId) throw new Error('Idempotency key belongs to another household');
            const shares = memoryStore.expense_shares.filter((s) => s.expense_id === existing.id).map((s) => ({ ...s, sharePaise: s.share_paise, userId: s.user_id }));
            return { ...existing, shares };
          }
        }

        const expenseId = crypto.randomUUID();
        const newExpense = {
          id: expenseId,
          household_id: householdId,
          payer_id: payerId,
          amount_paise: amountPaise,
          description: description.trim(),
          category,
          split_type: splitType,
          expense_date: expenseDate || new Date().toISOString(),
          idempotency_key: idempotencyKey,
          version: 1,
          is_void: false,
          deleted_at: null,
          created_at: new Date().toISOString()
        };
        memoryStore.expenses.push(newExpense);

        for (const s of calculatedShares) {
          memoryStore.expense_shares.push({
            id: crypto.randomUUID(),
            expense_id: expenseId,
            user_id: s.userId,
            share_paise: s.sharePaise
          });
        }

        const payer = await this.getProfile(payerId);
        recordActivityMem({
          householdId,
          actorId: payerId,
          eventType: EVENT_TYPES.EXPENSE_CREATED,
          description: `${payer?.full_name || 'Someone'} added ₹${(amountPaise / 100).toLocaleString('en-IN')} expense (${description.trim()})`,
          entityType: 'expense',
          entityId: expenseId,
          metadata: { amountPaise, description: description.trim(), category },
          outboxPayload: { expense: newExpense, shares: calculatedShares }
        });
        notifyUsersMem({
          householdId,
          userIds: participants.filter((id) => id !== payerId),
          type: 'expense_added',
          title: 'New Shared Expense',
          message: `${payer?.full_name || 'A roommate'} added "${description.trim()}" (₹${(amountPaise / 100).toLocaleString('en-IN')}).`,
          entityType: 'expense',
          entityId: expenseId
        });

        return { ...newExpense, shares: calculatedShares };
      }
    );
  },

  async updateExpense({
    expenseId,
    householdId,
    userId,
    userRole,
    payerId,
    amountPaise,
    description,
    category,
    splitType,
    participants,
    customAmounts = {},
    percentages = {},
    weights = {}
  }) {
    const members = await this.getHouseholdMembers(householdId);
    const memberSet = new Set(members.map((m) => m.user_id));

    return withTransaction(
      async (client) => {
        const curRes = await client.query('SELECT * FROM expenses WHERE id = $1 AND household_id = $2 AND is_void = false FOR UPDATE', [expenseId, householdId]);
        const current = curRes.rows[0];
        if (!current) throw new Error('Expense not found');
        if (current.payer_id !== userId && userRole !== 'admin') {
          throw new Error('Forbidden: Only the payer or a household admin can edit this expense');
        }

        const nextPayer = payerId || current.payer_id;
        const nextAmount = amountPaise ?? Number(current.amount_paise);
        const nextDesc = (description ?? current.description).trim();
        const nextCat = category || current.category;
        const nextSplit = splitType || current.split_type;
        let nextParticipants = participants;
        if (!nextParticipants || nextParticipants.length === 0) {
          const oldShares = await client.query('SELECT user_id FROM expense_shares WHERE expense_id = $1', [expenseId]);
          nextParticipants = oldShares.rows.map((r) => r.user_id);
        }
        if (!memberSet.has(nextPayer) || nextParticipants.some((pid) => !memberSet.has(pid))) {
          throw new Error('Payer and participants must be active household members');
        }

        const calculatedShares = calculateSplit({
          totalPaise: nextAmount,
          splitType: nextSplit,
          participants: nextParticipants,
          customAmounts,
          percentages,
          weights
        });

        const updRes = await client.query(
          `UPDATE expenses
           SET payer_id = $1, amount_paise = $2, description = $3, category = $4, split_type = $5, version = version + 1, updated_at = NOW()
           WHERE id = $6 AND household_id = $7
           RETURNING *`,
          [nextPayer, nextAmount, nextDesc, nextCat, nextSplit, expenseId, householdId]
        );
        await client.query('DELETE FROM expense_shares WHERE expense_id = $1', [expenseId]);
        for (const s of calculatedShares) {
          await client.query('INSERT INTO expense_shares (expense_id, user_id, share_paise) VALUES ($1, $2, $3)', [expenseId, s.userId, s.sharePaise]);
        }
        const actor = await this.getProfile(userId);
        await recordActivityPg(client, {
          householdId,
          actorId: userId,
          eventType: EVENT_TYPES.EXPENSE_UPDATED,
          description: `${actor?.full_name || 'Someone'} updated expense "${nextDesc}"`,
          entityType: 'expense',
          entityId: expenseId,
          outboxPayload: { expense: { ...updRes.rows[0], amount_paise: Number(updRes.rows[0].amount_paise) }, shares: calculatedShares }
        });
        return { ...updRes.rows[0], amount_paise: Number(updRes.rows[0].amount_paise), shares: calculatedShares };
      },
      async () => {
        const current = memoryStore.expenses.find((e) => e.id === expenseId && e.household_id === householdId && !e.is_void);
        if (!current) throw new Error('Expense not found');
        if (current.payer_id !== userId && userRole !== 'admin') {
          throw new Error('Forbidden: Only the payer or a household admin can edit this expense');
        }

        const nextPayer = payerId || current.payer_id;
        const nextAmount = amountPaise ?? current.amount_paise;
        const nextDesc = (description ?? current.description).trim();
        const nextCat = category || current.category;
        const nextSplit = splitType || current.split_type;
        const nextParticipants = (participants && participants.length > 0)
          ? participants
          : memoryStore.expense_shares.filter((s) => s.expense_id === expenseId).map((s) => s.user_id);

        if (!memberSet.has(nextPayer) || nextParticipants.some((pid) => !memberSet.has(pid))) {
          throw new Error('Payer and participants must be active household members');
        }

        const calculatedShares = calculateSplit({
          totalPaise: nextAmount,
          splitType: nextSplit,
          participants: nextParticipants,
          customAmounts,
          percentages,
          weights
        });

        current.payer_id = nextPayer;
        current.amount_paise = nextAmount;
        current.description = nextDesc;
        current.category = nextCat;
        current.split_type = nextSplit;
        current.version += 1;

        memoryStore.expense_shares = memoryStore.expense_shares.filter((s) => s.expense_id !== expenseId);
        for (const s of calculatedShares) {
          memoryStore.expense_shares.push({ id: crypto.randomUUID(), expense_id: expenseId, user_id: s.userId, share_paise: s.sharePaise });
        }
        const actor = await this.getProfile(userId);
        recordActivityMem({
          householdId,
          actorId: userId,
          eventType: EVENT_TYPES.EXPENSE_UPDATED,
          description: `${actor?.full_name || 'Someone'} updated expense "${nextDesc}"`,
          entityType: 'expense',
          entityId: expenseId,
          outboxPayload: { expense: current, shares: calculatedShares }
        });
        return { ...current, shares: calculatedShares };
      }
    );
  },

  async voidExpense({ expenseId, householdId, userId, userRole }) {
    return withTransaction(
      async (client) => {
        const curRes = await client.query('SELECT * FROM expenses WHERE id = $1 AND household_id = $2 AND is_void = false FOR UPDATE', [expenseId, householdId]);
        const current = curRes.rows[0];
        if (!current) throw new Error('Expense not found');
        if (current.payer_id !== userId && userRole !== 'admin') {
          throw new Error('Forbidden: Only the payer or a household admin can delete this expense');
        }
        const res = await client.query(
          `UPDATE expenses SET is_void = true, deleted_at = NOW(), version = version + 1
           WHERE id = $1 AND household_id = $2
           RETURNING *`,
          [expenseId, householdId]
        );
        const expense = res.rows[0];
        const user = await this.getProfile(userId);
        await recordActivityPg(client, {
          householdId,
          actorId: userId,
          eventType: EVENT_TYPES.EXPENSE_DELETED,
          description: `${user?.full_name || 'Someone'} deleted expense: ${expense.description}`,
          entityType: 'expense',
          entityId: expenseId,
          outboxPayload: { expenseId, householdId }
        });
        return { ...expense, amount_paise: Number(expense.amount_paise) };
      },
      async () => {
        const expense = memoryStore.expenses.find((e) => e.id === expenseId && e.household_id === householdId && !e.is_void);
        if (!expense) throw new Error('Expense not found');
        if (expense.payer_id !== userId && userRole !== 'admin') {
          throw new Error('Forbidden: Only the payer or a household admin can delete this expense');
        }
        expense.is_void = true;
        expense.deleted_at = new Date().toISOString();
        expense.version += 1;
        const user = await this.getProfile(userId);
        recordActivityMem({
          householdId,
          actorId: userId,
          eventType: EVENT_TYPES.EXPENSE_DELETED,
          description: `${user?.full_name || 'Someone'} deleted expense: ${expense.description}`,
          entityType: 'expense',
          entityId: expenseId,
          outboxPayload: { expenseId, householdId }
        });
        return expense;
      }
    );
  },

  async getBalances(householdId) {
    const members = await this.getHouseholdMembers(householdId);
    const memberIds = members.map((m) => m.user_id);

    let expenses = [];
    let shares = [];
    let settlements = [];

    if (!isDbKnownOffline()) {
      const expRes = await queryDb(`SELECT id, payer_id, amount_paise FROM expenses WHERE household_id = $1 AND is_void = false`, [householdId]);
      if (expRes) {
        expenses = expRes.rows.map((e) => ({ ...e, amount_paise: Number(e.amount_paise) }));
        const expIds = expenses.map((e) => e.id);
        if (expIds.length > 0) {
          const shareRes = await queryDb(`SELECT expense_id, user_id, share_paise FROM expense_shares WHERE expense_id = ANY($1::uuid[])`, [expIds]);
          if (shareRes) shares = shareRes.rows.map((s) => ({ ...s, share_paise: Number(s.share_paise) }));
        }
        const setRes = await queryDb(`SELECT sender_id, recipient_id, amount_paise FROM settlements WHERE household_id = $1`, [householdId]);
        if (setRes) settlements = setRes.rows.map((s) => ({ ...s, amount_paise: Number(s.amount_paise) }));
      } else {
        expenses = memoryStore.expenses.filter((e) => e.household_id === householdId && !e.is_void);
        const expenseIds = new Set(expenses.map((e) => e.id));
        shares = memoryStore.expense_shares.filter((s) => expenseIds.has(s.expense_id));
        settlements = memoryStore.settlements.filter((s) => s.household_id === householdId);
      }
    } else {
      expenses = memoryStore.expenses.filter((e) => e.household_id === householdId && !e.is_void);
      const expenseIds = new Set(expenses.map((e) => e.id));
      shares = memoryStore.expense_shares.filter((s) => expenseIds.has(s.expense_id));
      settlements = memoryStore.settlements.filter((s) => s.household_id === householdId);
    }

    const rawBalances = calculateBalances({ memberIds, expenses, expenseShares: shares, settlements });
    const suggestions = calculateSettlementSuggestions(rawBalances);

    const enrichedBalances = {};
    for (const [uid, b] of Object.entries(rawBalances)) {
      const profile = members.find((m) => m.user_id === uid) || {};
      enrichedBalances[uid] = { ...b, user_name: profile.full_name || 'Member', avatar_url: profile.avatar_url };
    }

    const enrichedSuggestions = suggestions.map((s) => {
      const from = members.find((m) => m.user_id === s.fromUserId) || {};
      const to = members.find((m) => m.user_id === s.toUserId) || {};
      return { ...s, fromUserName: from.full_name || 'Member', toUserName: to.full_name || 'Member' };
    });

    return { balances: enrichedBalances, settlementSuggestions: enrichedSuggestions, suggestions: enrichedSuggestions };
  },

  async recordSettlement({ householdId, senderId, recipientId, amountPaise, notes = '', recordedBy, idempotencyKey = null }) {
    const members = await this.getHouseholdMembers(householdId);
    const memberSet = new Set(members.map((m) => m.user_id));
    if (!memberSet.has(senderId) || !memberSet.has(recipientId)) {
      throw new Error('Sender and recipient must both be active members of this household');
    }

    return withTransaction(
      async (client) => {
        // Serialize concurrent settlement mutations per household
        await client.query('SELECT id FROM households WHERE id = $1 FOR UPDATE', [householdId]);

        if (idempotencyKey) {
          const existing = await client.query('SELECT * FROM settlements WHERE idempotency_key = $1', [idempotencyKey]);
          if (existing.rows[0]) {
            if (existing.rows[0].household_id !== householdId) throw new Error('Idempotency key belongs to another household');
            return { ...existing.rows[0], amount_paise: Number(existing.rows[0].amount_paise) };
          }
        }

        const id = crypto.randomUUID();
        const res = await client.query(
          `INSERT INTO settlements (id, household_id, sender_id, recipient_id, amount_paise, notes, recorded_by, idempotency_key)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
          [id, householdId, senderId, recipientId, amountPaise, notes, recordedBy, idempotencyKey]
        );
        const settlement = { ...res.rows[0], amount_paise: Number(res.rows[0].amount_paise) };
        const sender = await this.getProfile(senderId);
        const recipient = await this.getProfile(recipientId);

        await recordActivityPg(client, {
          householdId,
          actorId: recordedBy,
          eventType: EVENT_TYPES.SETTLEMENT_COMPLETED,
          description: `${sender?.full_name || 'Member'} paid ₹${(amountPaise / 100).toLocaleString('en-IN')} to ${recipient?.full_name || 'Member'}`,
          entityType: 'settlement',
          entityId: id,
          metadata: { amountPaise, senderId, recipientId },
          outboxPayload: { settlement }
        });

        await notifyUsersPg(client, {
          householdId,
          userIds: [recipientId],
          type: 'settlement_received',
          title: 'Settlement Recorded',
          message: `${sender?.full_name || 'Roommate'} recorded a ₹${(amountPaise / 100).toLocaleString('en-IN')} payment to you.`,
          entityType: 'settlement',
          entityId: id
        });

        return settlement;
      },
      async () => {
        if (idempotencyKey) {
          const existing = memoryStore.settlements.find((s) => s.idempotency_key === idempotencyKey);
          if (existing) {
            if (existing.household_id !== householdId) throw new Error('Idempotency key belongs to another household');
            return existing;
          }
        }

        const id = crypto.randomUUID();
        const settlement = {
          id,
          household_id: householdId,
          sender_id: senderId,
          recipient_id: recipientId,
          amount_paise: amountPaise,
          notes,
          recorded_by: recordedBy,
          idempotency_key: idempotencyKey,
          settlement_date: new Date().toISOString(),
          created_at: new Date().toISOString()
        };
        memoryStore.settlements.push(settlement);

        const sender = await this.getProfile(senderId);
        const recipient = await this.getProfile(recipientId);
        recordActivityMem({
          householdId,
          actorId: recordedBy,
          eventType: EVENT_TYPES.SETTLEMENT_COMPLETED,
          description: `${sender?.full_name || 'Member'} paid ₹${(amountPaise / 100).toLocaleString('en-IN')} to ${recipient?.full_name || 'Member'}`,
          entityType: 'settlement',
          entityId: id,
          metadata: { amountPaise, senderId, recipientId },
          outboxPayload: { settlement }
        });
        notifyUsersMem({
          householdId,
          userIds: [recipientId],
          type: 'settlement_received',
          title: 'Settlement Recorded',
          message: `${sender?.full_name || 'Roommate'} recorded a ₹${(amountPaise / 100).toLocaleString('en-IN')} payment to you.`,
          entityType: 'settlement',
          entityId: id
        });

        return settlement;
      }
    );
  },

  async getSettlements(householdId) {
    const res = await queryDb(
      `SELECT s.*,
              sender.full_name as sender_name, sender.avatar_url as sender_avatar,
              rec.full_name as recipient_name, rec.avatar_url as recipient_avatar
       FROM settlements s
       JOIN profiles sender ON s.sender_id = sender.id
       JOIN profiles rec ON s.recipient_id = rec.id
       WHERE s.household_id = $1
       ORDER BY s.settlement_date DESC`,
      [householdId]
    );
    if (res) return res.rows.map((r) => ({ ...r, amount_paise: Number(r.amount_paise) }));

    return memoryStore.settlements
      .filter((s) => s.household_id === householdId)
      .map((s) => {
        const sender = memoryStore.profiles.find((p) => p.id === s.sender_id) || {};
        const recipient = memoryStore.profiles.find((p) => p.id === s.recipient_id) || {};
        return {
          ...s,
          sender_name: sender.full_name,
          sender_avatar: sender.avatar_url,
          recipient_name: recipient.full_name,
          recipient_avatar: recipient.avatar_url
        };
      })
      .sort((a, b) => new Date(b.settlement_date) - new Date(a.settlement_date));
  },

  // ==========================================
  // Shopping Lists & Items
  // ==========================================
  async getShoppingLists(householdId) {
    const res = await queryDb(`SELECT * FROM shopping_lists WHERE household_id = $1 AND is_archived = false ORDER BY created_at ASC`, [householdId]);
    if (res) return res.rows;
    return memoryStore.shopping_lists.filter((l) => l.household_id === householdId && !l.is_archived);
  },

  async createShoppingList({ householdId, name, createdBy }) {
    const res = await queryDb(
      `INSERT INTO shopping_lists (household_id, name, created_by) VALUES ($1, $2, $3) RETURNING *`,
      [householdId, name.trim(), createdBy]
    );
    if (res && res.rows[0]) return res.rows[0];
    const list = { id: crypto.randomUUID(), household_id: householdId, name: name.trim(), created_by: createdBy, is_archived: false, created_at: new Date().toISOString() };
    memoryStore.shopping_lists.push(list);
    return list;
  },

  async getShoppingItems(householdId, filter = {}) {
    const status = typeof filter === 'string' ? filter : filter?.status;
    const listId = typeof filter === 'object' ? filter?.listId : null;
    let sql = `
      SELECT i.*, p.full_name as assigned_name, p.avatar_url as assigned_avatar
      FROM shopping_items i
      LEFT JOIN profiles p ON i.assigned_to = p.id
      WHERE i.household_id = $1
    `;
    const params = [householdId];
    if (status) {
      params.push(status);
      sql += ` AND i.status = $${params.length}`;
    }
    if (listId) {
      params.push(listId);
      sql += ` AND i.list_id = $${params.length}`;
    }
    sql += ` ORDER BY i.created_at DESC`;

    const res = await queryDb(sql, params);
    if (res) return res.rows;

    let items = memoryStore.shopping_items.filter((i) => i.household_id === householdId);
    if (status) items = items.filter((i) => i.status === status);
    if (listId) items = items.filter((i) => i.list_id === listId);
    return items.map((i) => {
      const assigned = memoryStore.profiles.find((p) => p.id === i.assigned_to) || {};
      return { ...i, assigned_name: assigned.full_name, assigned_avatar: assigned.avatar_url };
    });
  },

  async addShoppingItem({ householdId, listId = null, itemName, quantity = '1', category = 'groceries', assignedTo, addedBy }) {
    return withTransaction(
      async (client) => {
        const res = await client.query(
          `INSERT INTO shopping_items (household_id, list_id, item_name, quantity, category, assigned_to, added_by, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending') RETURNING *`,
          [householdId, listId, itemName.trim(), quantity, category, assignedTo || null, addedBy]
        );
        const item = res.rows[0];
        const adder = await this.getProfile(addedBy);
        await recordActivityPg(client, {
          householdId,
          actorId: addedBy,
          eventType: EVENT_TYPES.SHOPPING_ITEM_ADDED,
          description: `${adder?.full_name || 'Someone'} added ${item.item_name} (${quantity}) to shopping list`,
          entityType: 'shopping_item',
          entityId: item.id,
          outboxPayload: { item }
        });
        return item;
      },
      async () => {
        const newItem = {
          id: crypto.randomUUID(),
          household_id: householdId,
          list_id: listId,
          item_name: itemName.trim(),
          quantity,
          category,
          assigned_to: assignedTo || null,
          added_by: addedBy,
          status: 'pending',
          created_at: new Date().toISOString()
        };
        memoryStore.shopping_items.unshift(newItem);
        const adder = await this.getProfile(addedBy);
        recordActivityMem({
          householdId,
          actorId: addedBy,
          eventType: EVENT_TYPES.SHOPPING_ITEM_ADDED,
          description: `${adder?.full_name || 'Someone'} added ${newItem.item_name} (${quantity}) to shopping list`,
          entityType: 'shopping_item',
          entityId: newItem.id,
          outboxPayload: { item: newItem }
        });
        return newItem;
      }
    );
  },

  async updateShoppingItem(arg1, arg2, arg3) {
    let itemId, householdId, updates, actorId;
    if (typeof arg1 === 'object') {
      itemId = arg1.itemId;
      householdId = arg1.householdId;
      actorId = arg1.purchasedBy || arg1.actorId;
      updates = {};
      if (arg1.status !== undefined) updates.status = arg1.status;
      if (arg1.quantity !== undefined) updates.quantity = arg1.quantity;
      if (arg1.item_name !== undefined) updates.item_name = arg1.item_name;
      if (arg1.assigned_to !== undefined) updates.assigned_to = arg1.assigned_to;
      if (arg1.status === 'purchased') updates.purchased_by = actorId;
    } else {
      itemId = arg1;
      householdId = arg2;
      updates = arg3 || {};
    }

    return withTransaction(
      async (client) => {
        const curRes = await client.query(`SELECT * FROM shopping_items WHERE id = $1 AND household_id = $2 FOR UPDATE`, [itemId, householdId]);
        if (!curRes.rows[0]) throw new Error('Shopping item not found');
        const cur = curRes.rows[0];
        const nextStatus = updates.status ?? cur.status;
        const nextQty = updates.quantity ?? cur.quantity;
        const nextName = updates.item_name ?? cur.item_name;
        const nextAssigned = updates.assigned_to !== undefined ? updates.assigned_to : cur.assigned_to;
        const nextPurchasedBy = nextStatus === 'purchased' ? (updates.purchased_by || actorId || cur.purchased_by) : null;
        const nextPurchasedAt = nextStatus === 'purchased' ? (cur.purchased_at || new Date().toISOString()) : null;

        const res = await client.query(
          `UPDATE shopping_items
           SET status = $1, quantity = $2, item_name = $3, assigned_to = $4, purchased_by = $5, purchased_at = $6, updated_at = NOW()
           WHERE id = $7 AND household_id = $8 RETURNING *`,
          [nextStatus, nextQty, nextName, nextAssigned, nextPurchasedBy, nextPurchasedAt, itemId, householdId]
        );
        const item = res.rows[0];
        const actor = actorId ? await this.getProfile(actorId) : null;
        await recordActivityPg(client, {
          householdId,
          actorId,
          eventType: EVENT_TYPES.SHOPPING_ITEM_UPDATED,
          description: nextStatus === 'purchased' && cur.status !== 'purchased'
            ? `${actor?.full_name || 'Someone'} purchased ${item.item_name}`
            : `${actor?.full_name || 'Someone'} updated ${item.item_name}`,
          entityType: 'shopping_item',
          entityId: item.id,
          outboxPayload: { item }
        });
        return item;
      },
      async () => {
        const item = memoryStore.shopping_items.find((i) => i.id === itemId && i.household_id === householdId);
        if (!item) throw new Error('Shopping item not found');
        const prevStatus = item.status;
        Object.assign(item, updates, { updated_at: new Date().toISOString() });
        if (item.status === 'purchased' && !item.purchased_at) item.purchased_at = new Date().toISOString();
        const actor = actorId ? await this.getProfile(actorId) : null;
        recordActivityMem({
          householdId,
          actorId,
          eventType: EVENT_TYPES.SHOPPING_ITEM_UPDATED,
          description: item.status === 'purchased' && prevStatus !== 'purchased'
            ? `${actor?.full_name || 'Someone'} purchased ${item.item_name}`
            : `${actor?.full_name || 'Someone'} updated ${item.item_name}`,
          entityType: 'shopping_item',
          entityId: item.id,
          outboxPayload: { item }
        });
        return item;
      }
    );
  },

  async deleteShoppingItem({ itemId, householdId, actorId }) {
    return withTransaction(
      async (client) => {
        const res = await client.query(`DELETE FROM shopping_items WHERE id = $1 AND household_id = $2 RETURNING *`, [itemId, householdId]);
        if (!res.rows[0]) throw new Error('Shopping item not found');
        await recordActivityPg(client, {
          householdId,
          actorId,
          eventType: EVENT_TYPES.SHOPPING_ITEM_UPDATED,
          description: `Removed ${res.rows[0].item_name} from shopping list`,
          entityType: 'shopping_item',
          entityId: itemId,
          outboxPayload: { deletedItemId: itemId }
        });
        return { deleted: true, id: itemId };
      },
      async () => {
        const idx = memoryStore.shopping_items.findIndex((i) => i.id === itemId && i.household_id === householdId);
        if (idx === -1) throw new Error('Shopping item not found');
        const [removed] = memoryStore.shopping_items.splice(idx, 1);
        recordActivityMem({
          householdId,
          actorId,
          eventType: EVENT_TYPES.SHOPPING_ITEM_UPDATED,
          description: `Removed ${removed.item_name} from shopping list`,
          entityType: 'shopping_item',
          entityId: itemId,
          outboxPayload: { deletedItemId: itemId }
        });
        return { deleted: true, id: itemId };
      }
    );
  },

  async convertShoppingToExpense(params) {
    return this.convertShoppingItemToExpense(params);
  },

  async convertShoppingItemToExpense({ itemId, householdId, payerId, amountPaise, participants }) {
    const items = await this.getShoppingItems(householdId);
    const targetItem = items.find((i) => i.id === itemId);
    if (!targetItem) throw new Error('Shopping item not found');
    const members = await this.getHouseholdMembers(householdId);
    const finalParticipants = participants && participants.length > 0 ? participants : members.map((m) => m.user_id);

    const expense = await this.createExpense({
      householdId,
      payerId,
      amountPaise,
      description: `Shopping: ${targetItem.item_name}`,
      category: targetItem.category || 'groceries',
      splitType: SPLIT_TYPES.EQUAL,
      participants: finalParticipants
    });

    const updatedItem = await withTransaction(
      async (client) => {
        const res = await client.query(
          `UPDATE shopping_items SET status = 'purchased', purchased_by = $1, purchased_at = NOW(), linked_expense_id = $2 WHERE id = $3 AND household_id = $4 RETURNING *`,
          [payerId, expense.id, itemId, householdId]
        );
        return res.rows[0];
      },
      async () => {
        const item = memoryStore.shopping_items.find((i) => i.id === itemId && i.household_id === householdId);
        if (item) {
          item.status = 'purchased';
          item.purchased_by = payerId;
          item.purchased_at = new Date().toISOString();
          item.linked_expense_id = expense.id;
        }
        return item;
      }
    );

    return { item: updatedItem, expense };
  },

  // ==========================================
  // Chores, Rotations & History
  // ==========================================
  async getChores(householdId) {
    const res = await queryDb(
      `SELECT c.*, p.full_name as assigned_name, p.avatar_url as assigned_avatar,
              comp.full_name as last_completed_by_name,
              r.rotation_order, r.current_index
       FROM chores c
       LEFT JOIN profiles p ON c.assigned_to = p.id
       LEFT JOIN profiles comp ON c.last_completed_by = comp.id
       LEFT JOIN chore_rotations r ON r.chore_id = c.id
       WHERE c.household_id = $1
       ORDER BY c.due_date ASC NULLS LAST`,
      [householdId]
    );
    if (res) return res.rows;

    return memoryStore.chores
      .filter((c) => c.household_id === householdId)
      .map((c) => {
        const assigned = memoryStore.profiles.find((p) => p.id === c.assigned_to) || {};
        const comp = memoryStore.profiles.find((p) => p.id === c.last_completed_by) || {};
        const rot = memoryStore.chore_rotations.find((r) => r.chore_id === c.id);
        return {
          ...c,
          assigned_name: assigned.full_name,
          assigned_avatar: assigned.avatar_url,
          last_completed_by_name: comp.full_name,
          rotation_order: rot?.rotation_order || null,
          current_index: rot?.current_index ?? 0
        };
      })
      .sort((a, b) => new Date(a.due_date || 0) - new Date(b.due_date || 0));
  },

  async getChoreHistory(householdId, limit = 25) {
    const res = await queryDb(
      `SELECT a.*, c.title as chore_title, p.full_name as completed_by_name, m.full_name as assigned_to_name
       FROM chore_assignments a
       JOIN chores c ON a.chore_id = c.id
       LEFT JOIN profiles p ON a.completed_by = p.id
       LEFT JOIN profiles m ON a.assigned_to = m.id
       WHERE a.household_id = $1
       ORDER BY COALESCE(a.completed_at, a.created_at) DESC
       LIMIT $2`,
      [householdId, limit]
    );
    if (res) return res.rows;

    return memoryStore.chore_assignments
      .filter((a) => a.household_id === householdId)
      .slice(0, limit)
      .map((a) => ({
        ...a,
        chore_title: memoryStore.chores.find((c) => c.id === a.chore_id)?.title,
        completed_by_name: memoryStore.profiles.find((p) => p.id === a.completed_by)?.full_name,
        assigned_to_name: memoryStore.profiles.find((p) => p.id === a.assigned_to)?.full_name
      }));
  },

  async createChore({ householdId, title, description = '', assignedTo, dueDate, recurrence = 'daily', actorId = null }) {
    const members = await this.getHouseholdMembers(householdId);
    const rotationOrder = members.map((m) => m.user_id);
    const finalAssigned = assignedTo || rotationOrder[0] || null;
    const finalDue = dueDate || new Date(Date.now() + 86400000).toISOString();

    return withTransaction(
      async (client) => {
        const res = await client.query(
          `INSERT INTO chores (household_id, title, description, assigned_to, due_date, recurrence, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING *`,
          [householdId, title.trim(), description, finalAssigned, finalDue, recurrence]
        );
        const chore = res.rows[0];
        if (rotationOrder.length > 0 && recurrence !== 'none') {
          const idx = Math.max(0, rotationOrder.indexOf(finalAssigned));
          await client.query(
            `INSERT INTO chore_rotations (household_id, chore_id, rotation_order, current_index) VALUES ($1, $2, $3, $4)`,
            [householdId, chore.id, JSON.stringify(rotationOrder), idx]
          );
        }
        await client.query(
          `INSERT INTO chore_assignments (household_id, chore_id, assigned_to, status, due_date)
           VALUES ($1, $2, $3, 'assigned', $4)`,
          [householdId, chore.id, finalAssigned, finalDue]
        );
        const assignee = finalAssigned ? await this.getProfile(finalAssigned) : null;
        await recordActivityPg(client, {
          householdId,
          actorId: actorId || finalAssigned,
          eventType: EVENT_TYPES.CHORE_ASSIGNED,
          description: `Assigned chore "${chore.title}" to ${assignee?.full_name || 'Unassigned'}`,
          entityType: 'chore',
          entityId: chore.id,
          outboxPayload: { chore }
        });
        if (finalAssigned) {
          await notifyUsersPg(client, {
            householdId,
            userIds: [finalAssigned],
            type: 'chore_assigned',
            title: 'New Chore Assigned',
            message: `You were assigned "${chore.title}".`,
            entityType: 'chore',
            entityId: chore.id
          });
        }
        return chore;
      },
      async () => {
        const chore = {
          id: crypto.randomUUID(),
          household_id: householdId,
          title: title.trim(),
          description,
          assigned_to: finalAssigned,
          due_date: finalDue,
          recurrence,
          status: 'pending',
          created_at: new Date().toISOString()
        };
        memoryStore.chores.push(chore);
        if (rotationOrder.length > 0 && recurrence !== 'none') {
          memoryStore.chore_rotations.push({
            id: crypto.randomUUID(),
            household_id: householdId,
            chore_id: chore.id,
            rotation_order: rotationOrder,
            current_index: Math.max(0, rotationOrder.indexOf(finalAssigned))
          });
        }
        memoryStore.chore_assignments.unshift({
          id: crypto.randomUUID(),
          household_id: householdId,
          chore_id: chore.id,
          assigned_to: finalAssigned,
          completed_by: null,
          status: 'assigned',
          due_date: finalDue,
          completed_at: null,
          created_at: new Date().toISOString()
        });
        const assignee = finalAssigned ? await this.getProfile(finalAssigned) : null;
        recordActivityMem({
          householdId,
          actorId: actorId || finalAssigned,
          eventType: EVENT_TYPES.CHORE_ASSIGNED,
          description: `Assigned chore "${chore.title}" to ${assignee?.full_name || 'Unassigned'}`,
          entityType: 'chore',
          entityId: chore.id,
          outboxPayload: { chore }
        });
        if (finalAssigned) {
          notifyUsersMem({
            householdId,
            userIds: [finalAssigned],
            type: 'chore_assigned',
            title: 'New Chore Assigned',
            message: `You were assigned "${chore.title}".`,
            entityType: 'chore',
            entityId: chore.id
          });
        }
        return chore;
      }
    );
  },

  async updateChore({ choreId, householdId, updates, actorId }) {
    return withTransaction(
      async (client) => {
        const curRes = await client.query(`SELECT * FROM chores WHERE id = $1 AND household_id = $2 FOR UPDATE`, [choreId, householdId]);
        const cur = curRes.rows[0];
        if (!cur) throw new Error('Chore not found');
        const nextTitle = updates.title !== undefined ? updates.title.trim() : cur.title;
        const nextDesc = updates.description !== undefined ? updates.description : cur.description;
        const nextAssigned = updates.assigned_to !== undefined ? updates.assigned_to : cur.assigned_to;
        const nextDue = updates.due_date !== undefined ? updates.due_date : cur.due_date;
        const nextRec = updates.recurrence !== undefined ? updates.recurrence : cur.recurrence;

        const res = await client.query(
          `UPDATE chores SET title = $1, description = $2, assigned_to = $3, due_date = $4, recurrence = $5, updated_at = NOW()
           WHERE id = $6 AND household_id = $7 RETURNING *`,
          [nextTitle, nextDesc, nextAssigned, nextDue, nextRec, choreId, householdId]
        );
        const chore = res.rows[0];
        if (nextAssigned && nextAssigned !== cur.assigned_to) {
          await client.query(
            `INSERT INTO chore_assignments (household_id, chore_id, assigned_to, status, due_date) VALUES ($1, $2, $3, 'reassigned', $4)`,
            [householdId, choreId, nextAssigned, nextDue]
          );
          const assignee = await this.getProfile(nextAssigned);
          await recordActivityPg(client, {
            householdId,
            actorId,
            eventType: EVENT_TYPES.CHORE_ASSIGNED,
            description: `Reassigned "${chore.title}" to ${assignee?.full_name || 'Member'}`,
            entityType: 'chore',
            entityId: choreId,
            outboxPayload: { chore }
          });
          await notifyUsersPg(client, {
            householdId,
            userIds: [nextAssigned],
            type: 'chore_assigned',
            title: 'Chore Reassigned to You',
            message: `"${chore.title}" was assigned to you.`,
            entityType: 'chore',
            entityId: choreId
          });
        }
        return chore;
      },
      async () => {
        const chore = memoryStore.chores.find((c) => c.id === choreId && c.household_id === householdId);
        if (!chore) throw new Error('Chore not found');
        const prevAssigned = chore.assigned_to;
        Object.assign(chore, updates, { updated_at: new Date().toISOString() });
        if (chore.assigned_to && chore.assigned_to !== prevAssigned) {
          memoryStore.chore_assignments.unshift({
            id: crypto.randomUUID(),
            household_id: householdId,
            chore_id: choreId,
            assigned_to: chore.assigned_to,
            status: 'reassigned',
            due_date: chore.due_date,
            created_at: new Date().toISOString()
          });
          const assignee = await this.getProfile(chore.assigned_to);
          recordActivityMem({
            householdId,
            actorId,
            eventType: EVENT_TYPES.CHORE_ASSIGNED,
            description: `Reassigned "${chore.title}" to ${assignee?.full_name || 'Member'}`,
            entityType: 'chore',
            entityId: choreId,
            outboxPayload: { chore }
          });
          notifyUsersMem({
            householdId,
            userIds: [chore.assigned_to],
            type: 'chore_assigned',
            title: 'Chore Reassigned to You',
            message: `"${chore.title}" was assigned to you.`,
            entityType: 'chore',
            entityId: choreId
          });
        }
        return chore;
      }
    );
  },

  async deleteChore({ choreId, householdId }) {
    const res = await queryDb(`DELETE FROM chores WHERE id = $1 AND household_id = $2 RETURNING id`, [choreId, householdId]);
    if (res) {
      if (!res.rows[0]) throw new Error('Chore not found');
      return { deleted: true, id: choreId };
    }
    const idx = memoryStore.chores.findIndex((c) => c.id === choreId && c.household_id === householdId);
    if (idx === -1) throw new Error('Chore not found');
    memoryStore.chores.splice(idx, 1);
    return { deleted: true, id: choreId };
  },

  async completeChore(arg1, arg2, arg3) {
    const { choreId, householdId, completedBy } = typeof arg1 === 'object'
      ? arg1
      : { choreId: arg1, householdId: arg2, completedBy: arg3 };

    const members = await this.getHouseholdMembers(householdId);

    return withTransaction(
      async (client) => {
        const curRes = await client.query(`SELECT * FROM chores WHERE id = $1 AND household_id = $2 FOR UPDATE`, [choreId, householdId]);
        const chore = curRes.rows[0];
        if (!chore) throw new Error('Chore not found');

        await client.query(
          `INSERT INTO chore_assignments (household_id, chore_id, assigned_to, completed_by, status, due_date, completed_at)
           VALUES ($1, $2, $3, $4, 'completed', $5, NOW())`,
          [householdId, choreId, chore.assigned_to, completedBy, chore.due_date]
        );

        let nextAssignee = chore.assigned_to;
        let nextDue = chore.due_date;
        let nextStatus = 'completed';

        if (chore.recurrence && chore.recurrence !== 'none') {
          nextStatus = 'pending';
          nextDue = advanceDate(chore.due_date, chore.recurrence);
          const rotRes = await client.query(`SELECT * FROM chore_rotations WHERE chore_id = $1`, [choreId]);
          const order = rotRes.rows[0]?.rotation_order
            ? (typeof rotRes.rows[0].rotation_order === 'string' ? JSON.parse(rotRes.rows[0].rotation_order) : rotRes.rows[0].rotation_order)
            : members.map((m) => m.user_id);
          if (order.length > 0) {
            const nextIdx = ((rotRes.rows[0]?.current_index ?? 0) + 1) % order.length;
            nextAssignee = order[nextIdx];
            if (rotRes.rows[0]) {
              await client.query(`UPDATE chore_rotations SET current_index = $1, updated_at = NOW() WHERE chore_id = $2`, [nextIdx, choreId]);
            }
          }
        }

        const updRes = await client.query(
          `UPDATE chores
           SET status = $1, assigned_to = $2, due_date = $3, last_completed_at = NOW(), last_completed_by = $4, updated_at = NOW()
           WHERE id = $5 AND household_id = $6 RETURNING *`,
          [nextStatus, nextAssignee, nextDue, completedBy, choreId, householdId]
        );

        const completer = await this.getProfile(completedBy);
        await recordActivityPg(client, {
          householdId,
          actorId: completedBy,
          eventType: EVENT_TYPES.CHORE_COMPLETED,
          description: `${completer?.full_name || 'Someone'} completed ${chore.title}`,
          entityType: 'chore',
          entityId: choreId,
          outboxPayload: { chore: updRes.rows[0], completedBy }
        });

        return updRes.rows[0];
      },
      async () => {
        const chore = memoryStore.chores.find((c) => c.id === choreId && c.household_id === householdId);
        if (!chore) throw new Error('Chore not found');

        memoryStore.chore_assignments.unshift({
          id: crypto.randomUUID(),
          household_id: householdId,
          chore_id: choreId,
          assigned_to: chore.assigned_to,
          completed_by: completedBy,
          status: 'completed',
          due_date: chore.due_date,
          completed_at: new Date().toISOString(),
          created_at: new Date().toISOString()
        });

        chore.last_completed_at = new Date().toISOString();
        chore.last_completed_by = completedBy;

        if (chore.recurrence && chore.recurrence !== 'none') {
          chore.status = 'pending';
          chore.due_date = advanceDate(chore.due_date, chore.recurrence);
          const rot = memoryStore.chore_rotations.find((r) => r.chore_id === choreId);
          const order = rot?.rotation_order || members.map((m) => m.user_id);
          if (order.length > 0) {
            const nextIdx = ((rot?.current_index ?? 0) + 1) % order.length;
            chore.assigned_to = order[nextIdx];
            if (rot) rot.current_index = nextIdx;
          }
        } else {
          chore.status = 'completed';
        }

        const completer = await this.getProfile(completedBy);
        recordActivityMem({
          householdId,
          actorId: completedBy,
          eventType: EVENT_TYPES.CHORE_COMPLETED,
          description: `${completer?.full_name || 'Someone'} completed ${chore.title}`,
          entityType: 'chore',
          entityId: choreId,
          outboxPayload: { chore, completedBy }
        });
        return chore;
      }
    );
  },

  // ==========================================
  // Recurring Bills & Payment History
  // ==========================================
  async getBills(householdId) {
    // Auto-flag overdue bills in DB
    await queryDb(
      `UPDATE bills SET status = 'overdue', updated_at = NOW() WHERE household_id = $1 AND status = 'upcoming' AND due_date < NOW()`,
      [householdId]
    );
    const res = await queryDb(
      `SELECT b.*, b.amount_paise::text as amount_paise_str, p.full_name as responsible_name
       FROM bills b
       LEFT JOIN profiles p ON b.responsible_member_id = p.id
       WHERE b.household_id = $1
       ORDER BY b.due_date ASC`,
      [householdId]
    );
    if (res) {
      const paymentsRes = await queryDb(
        `SELECT bp.*, pr.full_name as paid_by_name
         FROM bill_payments bp
         JOIN profiles pr ON bp.paid_by = pr.id
         WHERE bp.household_id = $1
         ORDER BY bp.paid_at DESC LIMIT 50`,
        [householdId]
      );
      const payments = (paymentsRes?.rows || []).map((p) => ({ ...p, amount_paise: Number(p.amount_paise) }));
      return res.rows.map((r) => ({
        ...r,
        amount_paise: Number(r.amount_paise),
        payments: payments.filter((p) => p.bill_id === r.id)
      }));
    }

    const nowMs = Date.now();
    return memoryStore.bills
      .filter((b) => b.household_id === householdId)
      .map((b) => {
        if (b.status === 'upcoming' && new Date(b.due_date).getTime() < nowMs) {
          b.status = 'overdue';
        }
        const resp = memoryStore.profiles.find((p) => p.id === b.responsible_member_id) || {};
        const payments = memoryStore.bill_payments
          .filter((p) => p.bill_id === b.id)
          .map((p) => ({ ...p, paid_by_name: memoryStore.profiles.find((u) => u.id === p.paid_by)?.full_name }));
        return { ...b, responsible_name: resp.full_name, payments };
      })
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
  },

  async createBill({ householdId, title, amountPaise, dueDate, responsibleMemberId, isRecurring = false, recurrenceInterval = 'monthly', customIntervalDays = null, actorId = null }) {
    const initialStatus = new Date(dueDate).getTime() < Date.now() ? 'overdue' : 'upcoming';
    return withTransaction(
      async (client) => {
        const res = await client.query(
          `INSERT INTO bills (household_id, title, amount_paise, due_date, responsible_member_id, is_recurring, recurrence_interval, custom_interval_days, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
          [householdId, title.trim(), amountPaise, dueDate || new Date().toISOString(), responsibleMemberId || null, isRecurring, recurrenceInterval, customIntervalDays, initialStatus]
        );
        const bill = { ...res.rows[0], amount_paise: Number(res.rows[0].amount_paise) };
        await recordActivityPg(client, {
          householdId,
          actorId: actorId || responsibleMemberId,
          eventType: EVENT_TYPES.BILL_UPDATED,
          description: `Added bill "${bill.title}" (₹${(amountPaise / 100).toLocaleString('en-IN')})`,
          entityType: 'bill',
          entityId: bill.id,
          outboxPayload: { bill }
        });
        return bill;
      },
      async () => {
        const bill = {
          id: crypto.randomUUID(),
          household_id: householdId,
          title: title.trim(),
          amount_paise: amountPaise,
          due_date: dueDate || new Date(Date.now() + 7 * 86400000).toISOString(),
          responsible_member_id: responsibleMemberId,
          status: initialStatus,
          is_recurring: isRecurring,
          recurrence_interval: recurrenceInterval,
          custom_interval_days: customIntervalDays,
          created_at: new Date().toISOString()
        };
        memoryStore.bills.push(bill);
        recordActivityMem({
          householdId,
          actorId: actorId || responsibleMemberId,
          eventType: EVENT_TYPES.BILL_UPDATED,
          description: `Added bill "${bill.title}" (₹${(amountPaise / 100).toLocaleString('en-IN')})`,
          entityType: 'bill',
          entityId: bill.id,
          outboxPayload: { bill }
        });
        return bill;
      }
    );
  },

  async updateBill({ billId, householdId, updates }) {
    return withTransaction(
      async (client) => {
        const curRes = await client.query(`SELECT * FROM bills WHERE id = $1 AND household_id = $2 FOR UPDATE`, [billId, householdId]);
        const cur = curRes.rows[0];
        if (!cur) throw new Error('Bill not found');
        const nextTitle = updates.title !== undefined ? updates.title.trim() : cur.title;
        const nextAmt = updates.amount_paise !== undefined ? updates.amount_paise : Number(cur.amount_paise);
        const nextDue = updates.due_date !== undefined ? updates.due_date : cur.due_date;
        const nextRec = updates.is_recurring !== undefined ? updates.is_recurring : cur.is_recurring;
        const nextInt = updates.recurrence_interval !== undefined ? updates.recurrence_interval : cur.recurrence_interval;
        const nextCustom = updates.custom_interval_days !== undefined ? updates.custom_interval_days : cur.custom_interval_days;

        const res = await client.query(
          `UPDATE bills SET title = $1, amount_paise = $2, due_date = $3, is_recurring = $4, recurrence_interval = $5, custom_interval_days = $6, updated_at = NOW()
           WHERE id = $7 AND household_id = $8 RETURNING *`,
          [nextTitle, nextAmt, nextDue, nextRec, nextInt, nextCustom, billId, householdId]
        );
        return { ...res.rows[0], amount_paise: Number(res.rows[0].amount_paise) };
      },
      async () => {
        const bill = memoryStore.bills.find((b) => b.id === billId && b.household_id === householdId);
        if (!bill) throw new Error('Bill not found');
        Object.assign(bill, updates, { updated_at: new Date().toISOString() });
        return bill;
      }
    );
  },

  async deleteBill({ billId, householdId }) {
    const res = await queryDb(`DELETE FROM bills WHERE id = $1 AND household_id = $2 RETURNING id`, [billId, householdId]);
    if (res) {
      if (!res.rows[0]) throw new Error('Bill not found');
      return { deleted: true, id: billId };
    }
    const idx = memoryStore.bills.findIndex((b) => b.id === billId && b.household_id === householdId);
    if (idx === -1) throw new Error('Bill not found');
    memoryStore.bills.splice(idx, 1);
    return { deleted: true, id: billId };
  },

  async payBill({ billId, householdId, payerId, participants }) {
    const members = await this.getHouseholdMembers(householdId);
    const participantIds = participants && participants.length > 0 ? participants : members.map((m) => m.user_id);

    // Fetch bill first
    const bills = await this.getBills(householdId);
    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill) throw new Error('Bill not found');

    const expense = await this.createExpense({
      householdId,
      payerId,
      amountPaise: Number(targetBill.amount_paise),
      description: `Bill Payment: ${targetBill.title}`,
      category: 'utilities',
      splitType: SPLIT_TYPES.EQUAL,
      participants: participantIds
    });

    return withTransaction(
      async (client) => {
        const updatedBillRes = await client.query(
          `UPDATE bills SET status = 'paid', linked_expense_id = $1, last_paid_at = NOW(), updated_at = NOW()
           WHERE id = $2 AND household_id = $3 RETURNING *`,
          [expense.id, billId, householdId]
        );
        const paidBill = { ...updatedBillRes.rows[0], amount_paise: Number(updatedBillRes.rows[0].amount_paise) };

        await client.query(
          `INSERT INTO bill_payments (household_id, bill_id, paid_by, amount_paise, linked_expense_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [householdId, billId, payerId, paidBill.amount_paise, expense.id]
        );

        let nextBill = null;
        if (paidBill.is_recurring) {
          const nextDue = advanceDate(paidBill.due_date, paidBill.recurrence_interval, paidBill.custom_interval_days);
          const nextRes = await client.query(
            `INSERT INTO bills (household_id, title, amount_paise, due_date, responsible_member_id, status, is_recurring, recurrence_interval, custom_interval_days)
             VALUES ($1, $2, $3, $4, $5, 'upcoming', true, $6, $7) RETURNING *`,
            [householdId, paidBill.title, paidBill.amount_paise, nextDue, paidBill.responsible_member_id, paidBill.recurrence_interval, paidBill.custom_interval_days]
          );
          nextBill = { ...nextRes.rows[0], amount_paise: Number(nextRes.rows[0].amount_paise) };
        }

        const payer = await this.getProfile(payerId);
        await recordActivityPg(client, {
          householdId,
          actorId: payerId,
          eventType: EVENT_TYPES.BILL_PAID,
          description: `${payer?.full_name || 'Someone'} paid bill "${paidBill.title}" (₹${(paidBill.amount_paise / 100).toLocaleString('en-IN')})`,
          entityType: 'bill',
          entityId: billId,
          outboxPayload: { bill: paidBill, nextBill, expense }
        });
        await notifyUsersPg(client, {
          householdId,
          userIds: members.map((m) => m.user_id).filter((id) => id !== payerId),
          type: 'bill_paid',
          title: `Bill Paid: ${paidBill.title}`,
          message: `${payer?.full_name || 'Roommate'} paid ${paidBill.title} (₹${(paidBill.amount_paise / 100).toLocaleString('en-IN')}).`,
          entityType: 'bill',
          entityId: billId
        });

        return { bill: paidBill, nextBill, expense };
      },
      async () => {
        const bill = memoryStore.bills.find((b) => b.id === billId && b.household_id === householdId);
        if (!bill) throw new Error('Bill not found');
        bill.status = 'paid';
        bill.linked_expense_id = expense.id;
        bill.last_paid_at = new Date().toISOString();

        memoryStore.bill_payments.unshift({
          id: crypto.randomUUID(),
          household_id: householdId,
          bill_id: billId,
          paid_by: payerId,
          amount_paise: bill.amount_paise,
          linked_expense_id: expense.id,
          paid_at: new Date().toISOString()
        });

        let nextBill = null;
        if (bill.is_recurring) {
          nextBill = {
            id: crypto.randomUUID(),
            household_id: householdId,
            title: bill.title,
            amount_paise: bill.amount_paise,
            due_date: advanceDate(bill.due_date, bill.recurrence_interval, bill.custom_interval_days),
            responsible_member_id: bill.responsible_member_id,
            status: 'upcoming',
            is_recurring: true,
            recurrence_interval: bill.recurrence_interval,
            custom_interval_days: bill.custom_interval_days,
            created_at: new Date().toISOString()
          };
          memoryStore.bills.push(nextBill);
        }

        const payer = await this.getProfile(payerId);
        recordActivityMem({
          householdId,
          actorId: payerId,
          eventType: EVENT_TYPES.BILL_PAID,
          description: `${payer?.full_name || 'Someone'} paid bill "${bill.title}" (₹${(bill.amount_paise / 100).toLocaleString('en-IN')})`,
          entityType: 'bill',
          entityId: billId,
          outboxPayload: { bill, nextBill, expense }
        });
        notifyUsersMem({
          householdId,
          userIds: members.map((m) => m.user_id).filter((id) => id !== payerId),
          type: 'bill_paid',
          title: `Bill Paid: ${bill.title}`,
          message: `${payer?.full_name || 'Roommate'} paid ${bill.title} (₹${(bill.amount_paise / 100).toLocaleString('en-IN')}).`,
          entityType: 'bill',
          entityId: billId
        });

        return { bill, nextBill, expense };
      }
    );
  },

  async processRecurringAndDueBills() {
    // Flag overdue bills and generate reminder notifications for bills due within 48h
    const nowMs = Date.now();
    const soonMs = nowMs + 48 * 3600 * 1000;
    let updatedCount = 0;
    let notifiedCount = 0;

    if (!isDbKnownOffline()) {
      const overdueRes = await queryDb(`UPDATE bills SET status = 'overdue', updated_at = NOW() WHERE status = 'upcoming' AND due_date < NOW() RETURNING id`);
      if (overdueRes) {
        updatedCount = overdueRes.rows.length;
        const dueRes = await queryDb(
          `SELECT b.* FROM bills b WHERE b.status IN ('upcoming', 'overdue') AND b.due_date <= $1`,
          [new Date(soonMs).toISOString()]
        );
        for (const b of dueRes?.rows || []) {
          const members = await this.getHouseholdMembers(b.household_id);
          const existingNotif = await queryDb(
            `SELECT id FROM notifications WHERE entity_type = 'bill' AND entity_id = $1 AND type = 'bill_reminder' AND created_at > NOW() - INTERVAL '24 hours' LIMIT 1`,
            [b.id]
          );
          if (!existingNotif?.rows[0] && members.length > 0) {
            await withTransaction(
              async (client) => {
                await notifyUsersPg(client, {
                  householdId: b.household_id,
                  userIds: members.map((m) => m.user_id),
                  type: 'bill_reminder',
                  title: b.status === 'overdue' ? `Overdue Bill: ${b.title}` : `Bill Due Soon: ${b.title}`,
                  message: `${b.title} (₹${(Number(b.amount_paise) / 100).toLocaleString('en-IN')}) is ${b.status === 'overdue' ? 'overdue' : 'due soon'}.`,
                  entityType: 'bill',
                  entityId: b.id
                });
              },
              async () => {}
            );
            notifiedCount += members.length;
          }
        }
        return { updatedCount, notifiedCount };
      }
    }

    for (const b of memoryStore.bills) {
      if (b.status === 'upcoming' && new Date(b.due_date).getTime() < nowMs) {
        b.status = 'overdue';
        updatedCount++;
      }
      if (['upcoming', 'overdue'].includes(b.status) && new Date(b.due_date).getTime() <= soonMs) {
        const already = memoryStore.notifications.some(
          (n) => n.entity_type === 'bill' && n.entity_id === b.id && n.type === 'bill_reminder' && (nowMs - new Date(n.created_at).getTime()) < 86400000
        );
        if (!already) {
          const members = await this.getHouseholdMembers(b.household_id);
          notifyUsersMem({
            householdId: b.household_id,
            userIds: members.map((m) => m.user_id),
            type: 'bill_reminder',
            title: b.status === 'overdue' ? `Overdue Bill: ${b.title}` : `Bill Due Soon: ${b.title}`,
            message: `${b.title} (₹${(b.amount_paise / 100).toLocaleString('en-IN')}) is ${b.status === 'overdue' ? 'overdue' : 'due soon'}.`,
            entityType: 'bill',
            entityId: b.id
          });
          notifiedCount += members.length;
        }
      }
    }
    return { updatedCount, notifiedCount };
  },

  async processDueChoreReminders() {
    const soonMs = Date.now() + 24 * 3600 * 1000;
    let notifiedCount = 0;

    if (!isDbKnownOffline()) {
      const res = await queryDb(
        `SELECT * FROM chores WHERE status = 'pending' AND assigned_to IS NOT NULL AND due_date IS NOT NULL AND due_date <= $1`,
        [new Date(soonMs).toISOString()]
      );
      if (res) {
        for (const c of res.rows) {
          const existing = await queryDb(
            `SELECT id FROM notifications WHERE entity_type = 'chore' AND entity_id = $1 AND type = 'chore_reminder' AND created_at > NOW() - INTERVAL '24 hours' LIMIT 1`,
            [c.id]
          );
          if (!existing?.rows[0]) {
            await withTransaction(
              async (client) => {
                await notifyUsersPg(client, {
                  householdId: c.household_id,
                  userIds: [c.assigned_to],
                  type: 'chore_reminder',
                  title: `Chore Reminder: ${c.title}`,
                  message: `Your chore "${c.title}" is due soon.`,
                  entityType: 'chore',
                  entityId: c.id
                });
              },
              async () => {}
            );
            notifiedCount++;
          }
        }
        return { notifiedCount };
      }
    }

    const nowMs = Date.now();
    for (const c of memoryStore.chores) {
      if (c.status === 'pending' && c.assigned_to && c.due_date && new Date(c.due_date).getTime() <= soonMs) {
        const already = memoryStore.notifications.some(
          (n) => n.entity_type === 'chore' && n.entity_id === c.id && n.type === 'chore_reminder' && (nowMs - new Date(n.created_at).getTime()) < 86400000
        );
        if (!already) {
          notifyUsersMem({
            householdId: c.household_id,
            userIds: [c.assigned_to],
            type: 'chore_reminder',
            title: `Chore Reminder: ${c.title}`,
            message: `Your chore "${c.title}" is due soon.`,
            entityType: 'chore',
            entityId: c.id
          });
          notifiedCount++;
        }
      }
    }
    return { notifiedCount };
  },

  // ==========================================
  // Polls & Decision Engine
  // ==========================================
  async getPolls(householdId, userId = null) {
    // Auto-close expired polls
    await queryDb(`UPDATE polls SET status = 'closed', updated_at = NOW() WHERE household_id = $1 AND status = 'active' AND expires_at IS NOT NULL AND expires_at <= NOW()`, [householdId]);

    const pollRes = await queryDb(`SELECT * FROM polls WHERE household_id = $1 ORDER BY created_at DESC`, [householdId]);
    if (pollRes) {
      const polls = [];
      for (const p of pollRes.rows) {
        const optRes = await queryDb(`SELECT * FROM poll_options WHERE poll_id = $1 ORDER BY id ASC`, [p.id]);
        const options = optRes ? optRes.rows : [];
        const totalVotes = options.reduce((sum, o) => sum + Number(o.votes_count || 0), 0);
        let userVotedOptionId = null;
        if (userId) {
          const userVoteRes = await queryDb(`SELECT option_id FROM poll_votes WHERE poll_id = $1 AND user_id = $2`, [p.id, userId]);
          userVotedOptionId = userVoteRes?.rows[0]?.option_id || null;
        }
        polls.push({
          ...p,
          options,
          totalVotes,
          userVotedOptionId,
          user_has_voted: Boolean(userVotedOptionId)
        });
      }
      return polls;
    }

    const nowMs = Date.now();
    return memoryStore.polls
      .filter((p) => p.household_id === householdId)
      .map((p) => {
        if (p.status === 'active' && p.expires_at && new Date(p.expires_at).getTime() <= nowMs) {
          p.status = 'closed';
        }
        const options = memoryStore.poll_options.filter((o) => o.poll_id === p.id);
        const totalVotes = options.reduce((sum, o) => sum + Number(o.votes_count || 0), 0);
        const userVote = userId ? memoryStore.poll_votes.find((v) => v.poll_id === p.id && v.user_id === userId) : null;
        return {
          ...p,
          options,
          totalVotes,
          userVotedOptionId: userVote?.option_id || null,
          user_has_voted: Boolean(userVote?.option_id)
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async createPoll({ householdId, question, createdBy, options = [], expiresAt }) {
    return withTransaction(
      async (client) => {
        const pollRes = await client.query(
          `INSERT INTO polls (household_id, question, created_by, expires_at, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING *`,
          [householdId, question.trim(), createdBy, expiresAt || new Date(Date.now() + 3 * 86400000).toISOString()]
        );
        const poll = pollRes.rows[0];
        const createdOptions = [];
        for (const opt of options) {
          const optRes = await client.query(
            `INSERT INTO poll_options (poll_id, text, votes_count) VALUES ($1, $2, 0) RETURNING *`,
            [poll.id, opt.trim()]
          );
          createdOptions.push(optRes.rows[0]);
        }
        const creator = await this.getProfile(createdBy);
        await recordActivityPg(client, {
          householdId,
          actorId: createdBy,
          eventType: EVENT_TYPES.POLL_CREATED,
          description: `${creator?.full_name || 'Someone'} started poll: "${poll.question}"`,
          entityType: 'poll',
          entityId: poll.id,
          outboxPayload: { poll: { ...poll, options: createdOptions, totalVotes: 0 } }
        });
        return { ...poll, options: createdOptions, totalVotes: 0 };
      },
      async () => {
        const pollId = crypto.randomUUID();
        const newPoll = {
          id: pollId,
          household_id: householdId,
          question: question.trim(),
          created_by: createdBy,
          expires_at: expiresAt || new Date(Date.now() + 3 * 86400000).toISOString(),
          status: 'active',
          created_at: new Date().toISOString()
        };
        memoryStore.polls.push(newPoll);
        const createdOpts = options.map((optText) => {
          const opt = { id: crypto.randomUUID(), poll_id: pollId, text: optText.trim(), votes_count: 0 };
          memoryStore.poll_options.push(opt);
          return opt;
        });
        const creator = await this.getProfile(createdBy);
        recordActivityMem({
          householdId,
          actorId: createdBy,
          eventType: EVENT_TYPES.POLL_CREATED,
          description: `${creator?.full_name || 'Someone'} started poll: "${newPoll.question}"`,
          entityType: 'poll',
          entityId: pollId,
          outboxPayload: { poll: { ...newPoll, options: createdOpts, totalVotes: 0 } }
        });
        return { ...newPoll, options: createdOpts, totalVotes: 0 };
      }
    );
  },

  async votePoll({ pollId, optionId, userId, householdId }) {
    return withTransaction(
      async (client) => {
        const pollRes = await client.query(`SELECT * FROM polls WHERE id = $1 AND household_id = $2 FOR UPDATE`, [pollId, householdId]);
        const poll = pollRes.rows[0];
        if (!poll) throw new Error('Poll not found');
        if (poll.status !== 'active' || (poll.expires_at && new Date(poll.expires_at) <= new Date())) {
          if (poll.status === 'active') await client.query(`UPDATE polls SET status = 'closed' WHERE id = $1`, [pollId]);
          throw new Error('This poll has closed or expired');
        }
        const optRes = await client.query(`SELECT * FROM poll_options WHERE id = $1 AND poll_id = $2`, [optionId, pollId]);
        if (!optRes.rows[0]) throw new Error('Invalid poll option');

        const existing = await client.query(`SELECT * FROM poll_votes WHERE poll_id = $1 AND user_id = $2`, [pollId, userId]);
        if (existing.rows[0]) {
          const err = new Error('Duplicate vote: You have already voted in this poll');
          err.statusCode = 409;
          throw err;
        }

        await client.query(`INSERT INTO poll_votes (poll_id, option_id, user_id) VALUES ($1, $2, $3)`, [pollId, optionId, userId]);
        await client.query(`UPDATE poll_options SET votes_count = votes_count + 1 WHERE id = $1`, [optionId]);

        const voter = await this.getProfile(userId);
        await recordActivityPg(client, {
          householdId,
          actorId: userId,
          eventType: EVENT_TYPES.POLL_VOTED,
          description: `${voter?.full_name || 'Someone'} voted in "${poll.question}"`,
          entityType: 'poll',
          entityId: pollId,
          outboxPayload: { pollId, optionId, userId }
        });
        return { success: true };
      },
      async () => {
        const poll = memoryStore.polls.find((p) => p.id === pollId && p.household_id === householdId);
        if (!poll) throw new Error('Poll not found');
        if (poll.status !== 'active' || (poll.expires_at && new Date(poll.expires_at).getTime() <= Date.now())) {
          poll.status = 'closed';
          throw new Error('This poll has closed or expired');
        }
        const opt = memoryStore.poll_options.find((o) => o.id === optionId && o.poll_id === pollId);
        if (!opt) throw new Error('Invalid poll option');

        const existingVote = memoryStore.poll_votes.find((v) => v.poll_id === pollId && v.user_id === userId);
        if (existingVote) {
          const err = new Error('Duplicate vote: You have already voted in this poll');
          err.statusCode = 409;
          throw err;
        }

        memoryStore.poll_votes.push({ id: crypto.randomUUID(), poll_id: pollId, option_id: optionId, user_id: userId, created_at: new Date().toISOString() });
        opt.votes_count += 1;

        const voter = await this.getProfile(userId);
        recordActivityMem({
          householdId,
          actorId: userId,
          eventType: EVENT_TYPES.POLL_VOTED,
          description: `${voter?.full_name || 'Someone'} voted in "${poll.question}"`,
          entityType: 'poll',
          entityId: pollId,
          outboxPayload: { pollId, optionId, userId }
        });
        return { success: true };
      }
    );
  },

  async closePoll({ pollId, householdId }) {
    const res = await queryDb(`UPDATE polls SET status = 'closed', updated_at = NOW() WHERE id = $1 AND household_id = $2 RETURNING *`, [pollId, householdId]);
    if (res) {
      if (!res.rows[0]) throw new Error('Poll not found');
      return res.rows[0];
    }
    const poll = memoryStore.polls.find((p) => p.id === pollId && p.household_id === householdId);
    if (!poll) throw new Error('Poll not found');
    poll.status = 'closed';
    return poll;
  },

  // ==========================================
  // Activity Feed, Notifications & Analytics
  // ==========================================
  async getActivity(householdId, limit = 20) {
    return this.getActivityEvents(householdId, limit);
  },

  async getActivityEvents(householdId, limit = 20) {
    const res = await queryDb(
      `SELECT e.*, p.full_name as actor_name, p.avatar_url as actor_avatar
       FROM household_events e
       LEFT JOIN profiles p ON e.actor_id = p.id
       WHERE e.household_id = $1
       ORDER BY e.created_at DESC
       LIMIT $2`,
      [householdId, limit]
    );
    if (res) return res.rows;

    return memoryStore.household_events
      .filter((e) => e.household_id === householdId)
      .slice(0, limit)
      .map((e) => {
        const actor = memoryStore.profiles.find((p) => p.id === e.actor_id) || {};
        return { ...e, actor_name: actor.full_name, actor_avatar: actor.avatar_url };
      });
  },

  async getNotifications(userId, householdId, { unreadOnly = false, limit = 30 } = {}) {
    let sql = `SELECT * FROM notifications WHERE user_id = $1 AND household_id = $2`;
    const params = [userId, householdId];
    if (unreadOnly) sql += ` AND is_read = false`;
    sql += ` ORDER BY created_at DESC LIMIT $3`;
    params.push(limit);

    const res = await queryDb(sql, params);
    if (res) {
      const unreadCount = res.rows.filter((n) => !n.is_read).length;
      return { notifications: res.rows, unreadCount };
    }

    let list = memoryStore.notifications.filter((n) => n.user_id === userId && n.household_id === householdId);
    if (unreadOnly) list = list.filter((n) => !n.is_read);
    const sliced = list.slice(0, limit);
    return { notifications: sliced, unreadCount: sliced.filter((n) => !n.is_read).length };
  },

  async markNotificationRead({ notificationId, userId }) {
    const res = await queryDb(
      `UPDATE notifications SET is_read = true, read_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING *`,
      [notificationId, userId]
    );
    if (res) {
      if (!res.rows[0]) throw new Error('Notification not found');
      return res.rows[0];
    }
    const notif = memoryStore.notifications.find((n) => n.id === notificationId && n.user_id === userId);
    if (!notif) throw new Error('Notification not found');
    notif.is_read = true;
    notif.read_at = new Date().toISOString();
    return notif;
  },

  async markAllNotificationsRead({ userId, householdId }) {
    await queryDb(`UPDATE notifications SET is_read = true, read_at = NOW() WHERE user_id = $1 AND household_id = $2 AND is_read = false`, [userId, householdId]);
    for (const n of memoryStore.notifications) {
      if (n.user_id === userId && n.household_id === householdId && !n.is_read) {
        n.is_read = true;
        n.read_at = new Date().toISOString();
      }
    }
    return { success: true };
  },

  async getAnalytics(householdId) {
    const [expenses, settlements, bills, balanceData, members] = await Promise.all([
      this.getExpenses(householdId),
      this.getSettlements(householdId),
      this.getBills(householdId),
      this.getBalances(householdId),
      this.getHouseholdMembers(householdId)
    ]);

    const totalSpentPaise = expenses.reduce((sum, e) => sum + e.amount_paise, 0);
    const categoryBreakdown = {};
    for (const e of expenses) {
      categoryBreakdown[e.category] = (categoryBreakdown[e.category] || 0) + e.amount_paise;
    }

    const now = new Date();
    const weeklyBreakdown = [];
    for (let i = 7; i >= 0; i--) {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - (i + 1) * 7);
      weekStart.setHours(0, 0, 0, 0);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 7);
      const weekExpenses = expenses.filter((e) => {
        const d = new Date(e.expense_date);
        return d >= weekStart && d < weekEnd;
      });
      weeklyBreakdown.push({
        weekStart: weekStart.toISOString(),
        label: weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        amountPaise: weekExpenses.reduce((sum, e) => sum + e.amount_paise, 0),
        count: weekExpenses.length
      });
    }

    const monthlyMap = new Map();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toISOString().slice(0, 7);
      monthlyMap.set(key, {
        month: key,
        label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
        amountPaise: 0,
        count: 0
      });
    }
    for (const e of expenses) {
      const key = new Date(e.expense_date).toISOString().slice(0, 7);
      if (monthlyMap.has(key)) {
        const bucket = monthlyMap.get(key);
        bucket.amountPaise += e.amount_paise;
        bucket.count += 1;
      }
    }

    const memberContributions = members.map((m) => {
      const bal = balanceData.balances[m.user_id] || {};
      return {
        userId: m.user_id,
        fullName: m.full_name,
        paidPaise: bal.totalPaidPaise || 0,
        sharePaise: bal.totalSharePaise || 0,
        netPaise: bal.netPaise || 0
      };
    });

    const totalSettledPaise = settlements.reduce((sum, s) => sum + s.amount_paise, 0);
    const pendingTotalPaise = (balanceData.suggestions || []).reduce((sum, s) => sum + s.amountPaise, 0);

    const paidBills = bills.filter((b) => b.status === 'paid');
    const upcomingBills = bills.filter((b) => b.status === 'upcoming');
    const overdueBills = bills.filter((b) => b.status === 'overdue');

    return {
      totalSpentPaise,
      budgetPaise: 3000000,
      categoryBreakdown,
      expenseCount: expenses.length,
      weeklyBreakdown,
      monthlyBreakdown: Array.from(monthlyMap.values()),
      memberContributions,
      settlementSummary: {
        totalSettledPaise,
        settlementCount: settlements.length,
        pendingTotalPaise
      },
      billHistory: {
        totalPaidPaise: paidBills.reduce((s, b) => s + b.amount_paise, 0),
        paidCount: paidBills.length,
        upcomingCount: upcomingBills.length,
        overdueCount: overdueBills.length
      }
    };
  },

  // ==========================================
  // Transactional Outbox
  // ==========================================
  async getPendingOutbox() {
    const res = await queryDb(`SELECT * FROM outbox_events WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50`);
    if (res) {
      return res.rows.map((r) => ({
        ...r,
        payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload
      }));
    }
    return memoryStore.outbox_events.filter((e) => e.status === 'pending');
  },

  async markOutboxDelivered(eventId) {
    await queryDb(`UPDATE outbox_events SET status = 'delivered', delivered_at = NOW() WHERE id = $1`, [eventId]);
    const e = memoryStore.outbox_events.find((ev) => ev.id === eventId);
    if (e) {
      e.status = 'delivered';
      e.delivered_at = new Date().toISOString();
    }
  }
};
