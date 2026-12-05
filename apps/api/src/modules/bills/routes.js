import { repository } from '../../database/repository.js';
import { authenticate, requireHouseholdMembership } from '../../middleware/auth.js';
import { validateBillInput } from '@roomsync/shared';

export async function billRoutes(fastify) {
  // List upcoming, overdue & paid bills with payment history
  fastify.get('/api/bills', { preHandler: [authenticate, requireHouseholdMembership] }, async (request) => {
    const bills = await repository.getBills(request.householdId);
    return { bills };
  });

  // Create bill
  fastify.post('/api/bills', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    const data = request.body || {};
    const validation = validateBillInput(data);
    if (!validation.isValid) {
      return reply.code(400).send({ error: 'Validation failed', details: validation.errors });
    }

    const bill = await repository.createBill({
      householdId: request.householdId,
      title: data.title,
      amountPaise: data.amount_paise,
      dueDate: data.due_date,
      responsibleMemberId: data.responsible_member_id || request.user.id,
      isRecurring: !!data.is_recurring,
      recurrenceInterval: data.recurrence_interval || 'monthly',
      customIntervalDays: data.custom_interval_days || null,
      actorId: request.user.id
    });
    return reply.code(201).send(bill);
  });

  // Update bill
  fastify.patch('/api/bills/:id', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    try {
      const bill = await repository.updateBill({
        billId: request.params.id,
        householdId: request.householdId,
        updates: request.body || {}
      });
      return { success: true, bill };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // Delete bill
  fastify.delete('/api/bills/:id', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    try {
      return await repository.deleteBill({ billId: request.params.id, householdId: request.householdId });
    } catch (err) {
      return reply.code(404).send({ error: err.message });
    }
  });

  // Mark bill paid -> creates linked household expense + payment history + advances recurring bill
  fastify.post('/api/bills/:id/pay', { preHandler: [authenticate, requireHouseholdMembership] }, async (request, reply) => {
    const { participants } = request.body || {};
    try {
      const result = await repository.payBill({
        billId: request.params.id,
        householdId: request.householdId,
        payerId: request.user.id,
        participants
      });
      return reply.code(200).send(result);
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });
}
