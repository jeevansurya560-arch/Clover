import { repository } from '../../database/repository.js';
import { authenticate, requireHouseholdMembership } from '../../middleware/auth.js';
import { validatePollInput } from '@roomsync/shared';

export async function pollRoutes(fastify) {
  // List polls with user vote status and totalVotes
  fastify.get('/api/polls', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    const polls = await repository.getPolls(request.householdId, request.user.id);
    return { polls };
  });

  // Create poll
  fastify.post('/api/polls', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    const data = request.body || {};
    const validation = validatePollInput(data);
    if (!validation.isValid) {
      return reply.code(400).send({ error: 'Validation failed', details: validation.errors });
    }

    const poll = await repository.createPoll({
      householdId: request.householdId,
      question: data.question,
      options: data.options,
      createdBy: request.user.id,
      expiresAt: data.expires_at
    });
    return reply.code(201).send(poll);
  });

  // Cast vote (prevents duplicate votes & expired polls)
  fastify.post('/api/polls/:id/vote', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    const { optionId } = request.body || {};
    if (!optionId) return reply.code(400).send({ error: 'optionId is required' });

    try {
      await repository.votePoll({
        pollId: request.params.id,
        optionId,
        userId: request.user.id,
        householdId: request.householdId
      });
      return { success: true };
    } catch (err) {
      return reply.code(err.statusCode || 400).send({ error: err.message });
    }
  });

  // Close poll manually
  fastify.post('/api/polls/:id/close', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    try {
      const poll = await repository.closePoll({
        pollId: request.params.id,
        householdId: request.householdId
      });
      return { success: true, poll };
    } catch (err) {
      return reply.code(404).send({ error: err.message });
    }
  });
}
