import { repository } from '../../database/repository.js';
import { authenticate, requireHouseholdMembership } from '../../middleware/auth.js';

export async function notificationRoutes(fastify) {
  fastify.get('/api/notifications', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    const unreadOnly = request.query?.unreadOnly === 'true';
    const limit = parseInt(request.query?.limit || '30', 10);
    return repository.getNotifications(request.user.id, request.householdId, { unreadOnly, limit });
  });

  fastify.patch('/api/notifications/:id/read', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    try {
      const notification = await repository.markNotificationRead({
        notificationId: request.params.id,
        userId: request.user.id
      });
      return { success: true, notification };
    } catch (err) {
      return reply.code(404).send({ error: err.message });
    }
  });

  fastify.post('/api/notifications/read-all', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    return repository.markAllNotificationsRead({
      userId: request.user.id,
      householdId: request.householdId
    });
  });
}
