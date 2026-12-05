import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { repository } from '../database/repository.js';

/**
 * Sign a JWT access token with unique jti for session revocation support.
 */
export function signAuthToken(user, { secret, expiresIn = '7d' } = {}) {
  const signingSecret = secret || process.env.JWT_SECRET || config.jwtSecret;
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    { sub: user.id, email: user.email, jti },
    signingSecret,
    { expiresIn }
  );
  const decoded = jwt.decode(token);
  const expiresAt = decoded?.exp ? new Date(decoded.exp * 1000).toISOString() : new Date(Date.now() + 7 * 86400000).toISOString();
  return { token, jti, expiresAt };
}

/**
 * Verify a JWT token and return decoded claims or null.
 */
export async function verifyBearerToken(token, env = process.env) {
  if (!token || typeof token !== 'string') return null;
  const secret = env.JWT_SECRET || process.env.JWT_SECRET || config.jwtSecret;
  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch {
    return null;
  }

  const userId = decoded?.sub || decoded?.userId;
  if (!userId) return null;

  if (decoded.jti) {
    const revoked = await repository.isSessionRevoked(decoded.jti);
    if (revoked) return null;
  }

  const user = await repository.getProfile(userId);
  if (!user) return null;

  return { user, decoded };
}

/**
 * Strict Authentication Middleware (No demo fallback, no raw UUID tokens).
 */
export async function authenticate(request, reply) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'Unauthorized: Bearer token is required' });
  }

  const token = authHeader.substring(7).trim();
  const verified = await verifyBearerToken(token);
  if (!verified) {
    return reply.code(401).send({ error: 'Unauthorized: Invalid or expired session token' });
  }

  request.user = verified.user;
  request.authClaims = verified.decoded;
}

/**
 * Enforce Household Scoping & Membership Isolation
 */
export async function requireHouseholdMembership(request, reply) {
  const explicitHouseholdId =
    request.headers['x-household-id'] ||
    request.params?.householdId ||
    request.query?.householdId ||
    request.body?.householdId;

  const memberships = await repository.getUserMemberships(request.user.id);

  if (!explicitHouseholdId) {
    if (memberships.length === 0) {
      return reply.code(403).send({ error: 'Forbidden: No active household memberships found for user' });
    }
    request.householdId = memberships[0].household_id;
    request.membership = memberships[0];
    return;
  }

  const activeMem = memberships.find((m) => m.household_id === explicitHouseholdId);
  if (!activeMem) {
    return reply.code(403).send({
      error: 'Forbidden: Household isolation violation. User is not an authorized member of this household.'
    });
  }

  request.householdId = explicitHouseholdId;
  request.membership = activeMem;
}

/**
 * Enforce Admin Role within Household
 */
export async function requireHouseholdAdmin(request, reply) {
  if (!request.membership || request.membership.role !== 'admin') {
    return reply.code(403).send({
      error: 'Forbidden: Household admin privileges required for this action.'
    });
  }
}
