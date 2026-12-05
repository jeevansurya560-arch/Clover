import { repository } from '../../database/repository.js';
import { authenticate, requireHouseholdMembership, requireHouseholdAdmin } from '../../middleware/auth.js';
import { validateInvitationInput } from '@roomsync/shared';

export async function householdRoutes(fastify) {
  // List current user's households
  fastify.get('/api/households', { preHandler: [authenticate] }, async (request) => {
    const memberships = await repository.getUserMemberships(request.user.id);
    return { households: memberships };
  });

  // Get current household details, members, and invitations
  fastify.get('/api/households/current', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    const [household, members, invitations] = await Promise.all([
      repository.getHousehold(request.householdId),
      repository.getHouseholdMembers(request.householdId),
      repository.getHouseholdInvitations(request.householdId)
    ]);
    return { household, members, myMembership: request.membership, invitations };
  });

  // Create new household
  fastify.post('/api/households', { preHandler: [authenticate] }, async (request, reply) => {
    const { name, currency } = request.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return reply.code(400).send({ error: 'Household name must be at least 2 characters' });
    }
    const household = await repository.createHousehold({
      name,
      currency: currency || 'INR',
      userId: request.user.id
    });
    return reply.code(201).send(household);
  });

  // Join existing household via join code
  fastify.post('/api/households/join', { preHandler: [authenticate] }, async (request, reply) => {
    const { joinCode } = request.body || {};
    if (!joinCode || typeof joinCode !== 'string') {
      return reply.code(400).send({ error: 'Join code is required' });
    }
    try {
      const household = await repository.joinHousehold({ joinCode, userId: request.user.id });
      return { success: true, household };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // List household invitations
  fastify.get('/api/households/invitations', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    const invitations = await repository.getHouseholdInvitations(request.householdId);
    return { invitations };
  });

  // Create an email invitation (admin only)
  fastify.post('/api/households/invitations', { preHandler: [authenticate, requireHouseholdMembership, requireHouseholdAdmin] }, async (request, reply) => {
    const validation = validateInvitationInput(request.body);
    if (!validation.isValid) {
      return reply.code(400).send({ error: 'Validation failed', details: validation.errors });
    }
    const invitation = await repository.createInvitation({
      householdId: request.householdId,
      inviterId: request.user.id,
      email: validation.data.email,
      role: validation.data.role
    });
    return reply.code(201).send({ invitation });
  });

  // Accept invitation by token
  fastify.post('/api/households/invitations/accept', { preHandler: [authenticate] }, async (request, reply) => {
    const { token } = request.body || {};
    if (!token) return reply.code(400).send({ error: 'Invitation token is required' });
    try {
      const household = await repository.acceptInvitation({
        token,
        userId: request.user.id,
        userEmail: request.user.email
      });
      return { success: true, household };
    } catch (err) {
      const code = err.message.startsWith('Forbidden') ? 403 : 400;
      return reply.code(code).send({ error: err.message });
    }
  });

  // Revoke pending invitation (admin only)
  fastify.delete('/api/households/invitations/:id', { preHandler: [authenticate, requireHouseholdMembership, requireHouseholdAdmin] }, async (request, reply) => {
    try {
      const invitation = await repository.revokeInvitation({
        invitationId: request.params.id,
        householdId: request.householdId
      });
      return { success: true, invitation };
    } catch (err) {
      return reply.code(404).send({ error: err.message });
    }
  });

  // Update member role (admin only)
  fastify.patch('/api/households/members/:userId/role', { preHandler: [authenticate, requireHouseholdMembership, requireHouseholdAdmin] }, async (request, reply) => {
    const { role } = request.body || {};
    try {
      const membership = await repository.updateMemberRole({
        householdId: request.householdId,
        targetUserId: request.params.userId,
        role
      });
      return { success: true, membership };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // Remove member (admin or self)
  fastify.delete('/api/households/members/:userId', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    const targetUserId = request.params.userId;
    if (targetUserId !== request.user.id && request.membership.role !== 'admin') {
      return reply.code(403).send({ error: 'Forbidden: Only household admins can remove other members' });
    }
    try {
      const membership = await repository.removeHouseholdMember({
        householdId: request.householdId,
        targetUserId,
        actorId: request.user.id
      });
      return { success: true, membership };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });
}
