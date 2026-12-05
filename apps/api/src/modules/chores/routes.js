import { repository } from '../../database/repository.js';
import { authenticate, requireHouseholdMembership } from '../../middleware/auth.js';
import { validateChoreInput } from '@roomsync/shared';

export async function choreRoutes(fastify) {
  // List chores and recent completion history
  fastify.get('/api/chores', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    const [chores, history] = await Promise.all([
      repository.getChores(request.householdId),
      repository.getChoreHistory(request.householdId)
    ]);
    return { chores, history };
  });

  // Chore completion history
  fastify.get('/api/chores/history', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    const history = await repository.getChoreHistory(request.householdId);
    return { history };
  });

  // Create chore
  fastify.post('/api/chores', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    const data = request.body || {};
    const validation = validateChoreInput(data);
    if (!validation.isValid) {
      return reply.code(400).send({ error: 'Validation failed', details: validation.errors });
    }

    const chore = await repository.createChore({
      householdId: request.householdId,
      title: data.title,
      description: data.description || '',
      assignedTo: data.assigned_to || null,
      dueDate: data.due_date,
      recurrence: data.recurrence || 'daily',
      actorId: request.user.id
    });
    return reply.code(201).send(chore);
  });

  // Edit or reassign chore
  fastify.patch('/api/chores/:id', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    try {
      const chore = await repository.updateChore({
        choreId: request.params.id,
        householdId: request.householdId,
        updates: request.body || {},
        actorId: request.user.id
      });
      return { success: true, chore };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // Delete chore
  fastify.delete('/api/chores/:id', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    try {
      return await repository.deleteChore({ choreId: request.params.id, householdId: request.householdId });
    } catch (err) {
      return reply.code(404).send({ error: err.message });
    }
  });

  // Complete chore (triggers rotation and next due date if recurring)
  fastify.post('/api/chores/:id/complete', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    try {
      const chore = await repository.completeChore({
        choreId: request.params.id,
        householdId: request.householdId,
        completedBy: request.user.id
      });
      return { success: true, chore };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });
}
