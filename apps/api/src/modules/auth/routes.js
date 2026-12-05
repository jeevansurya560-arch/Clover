import { repository } from '../../database/repository.js';
import { authenticate, signAuthToken } from '../../middleware/auth.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { validateRegisterInput, validateLoginInput } from '@roomsync/shared';

function isDemoAllowed() {
  return process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEMO_MODE === 'true';
}

export async function authRoutes(fastify) {
  // Register a new user
  fastify.post('/api/auth/register', async (request, reply) => {
    const validation = validateRegisterInput(request.body);
    if (!validation.isValid) {
      return reply.code(400).send({ error: 'Validation failed', details: validation.errors });
    }

    const { email, full_name, password } = validation.data;
    const existing = await repository.getProfileByEmail(email);
    if (existing) {
      return reply.code(409).send({ error: 'An account with this email already exists' });
    }

    const password_hash = await hashPassword(password);
    const user = await repository.createProfile({ email, full_name, password_hash });
    const { token, jti, expiresAt } = signAuthToken(user);
    await repository.createSession({ userId: user.id, tokenJti: jti, expiresAt });

    const memberships = await repository.getUserMemberships(user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(user.email);
    return reply.code(201).send({ token, user, memberships, pendingInvitations });
  });

  // Login with email & password
  fastify.post('/api/auth/login', async (request, reply) => {
    const validation = validateLoginInput(request.body);
    if (!validation.isValid) {
      return reply.code(400).send({ error: 'Validation failed', details: validation.errors });
    }

    const { email, password } = validation.data;
    const userWithAuth = await repository.getProfileWithAuthByEmail(email);
    if (!userWithAuth || !(await verifyPassword(password, userWithAuth.password_hash))) {
      return reply.code(401).send({ error: 'Invalid email or password' });
    }

    const { password_hash, ...user } = userWithAuth;
    const { token, jti, expiresAt } = signAuthToken(user);
    await repository.createSession({ userId: user.id, tokenJti: jti, expiresAt });

    const memberships = await repository.getUserMemberships(user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(user.email);
    return { token, user, memberships, pendingInvitations };
  });

  // Logout (revoke current JWT session)
  fastify.post('/api/auth/logout', { preHandler: [authenticate] }, async (request) => {
    if (request.authClaims?.jti) {
      await repository.revokeSession(request.authClaims.jti);
    }
    return { success: true };
  });

  // Get current user profile, households, and pending invitations
  fastify.get('/api/auth/me', { preHandler: [authenticate] }, async (request) => {
    const memberships = await repository.getUserMemberships(request.user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(request.user.email);
    return {
      user: request.user,
      memberships,
      pendingInvitations
    };
  });

  // Switch demo user (only in non-production or explicit ENABLE_DEMO_MODE=true)
  fastify.post('/api/auth/demo-switch', async (request, reply) => {
    if (!isDemoAllowed()) {
      return reply.code(403).send({ error: 'Demo mode is disabled in production' });
    }
    const { userId } = request.body || {};
    const user = await repository.getProfile(userId);
    if (!user) return reply.code(404).send({ error: 'User not found' });

    const { token, jti, expiresAt } = signAuthToken(user);
    await repository.createSession({ userId: user.id, tokenJti: jti, expiresAt });
    const memberships = await repository.getUserMemberships(user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(user.email);

    return { token, user, memberships, pendingInvitations };
  });

  // List demo profiles (restricted to demo mode; authenticated users use /api/households/current for members)
  fastify.get('/api/auth/profiles', async (request, reply) => {
    if (!isDemoAllowed()) {
      return reply.code(403).send({ error: 'Public profile listing is disabled in production' });
    }
    const profiles = await repository.getAllProfiles();
    return {
      profiles: profiles.filter((p) => p.email.endsWith('@roomsync.app'))
    };
  });
}
