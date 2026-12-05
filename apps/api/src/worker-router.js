import { repository } from './database/repository.js';
import { signAuthToken, verifyBearerToken } from './middleware/auth.js';
import { hashPassword, verifyPassword } from './utils/password.js';
import {
  validateRegisterInput,
  validateLoginInput,
  validateInvitationInput,
  validateExpenseInput,
  validateSettlementInput,
  validateShoppingItemInput,
  validateChoreInput,
  validateBillInput,
  validatePollInput
} from '@roomsync/shared';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-household-id, idempotency-key',
  'Access-Control-Allow-Credentials': 'true'
};

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders, ...securityHeaders }
  });
}

function errorResponse(message, status = 400, details = null) {
  const body = { error: message };
  if (details) body.details = details;
  return jsonResponse(body, status);
}

function isDemoAllowed(env) {
  return (env?.NODE_ENV || process.env.NODE_ENV) !== 'production' || (env?.ENABLE_DEMO_MODE || process.env.ENABLE_DEMO_MODE) === 'true';
}

async function authenticateRequest(request, env) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.substring(7).trim();
  return verifyBearerToken(token, env);
}

async function resolveHouseholdStrict(request, user, queryHouseholdId, bodyHouseholdId) {
  const explicitHouseholdId = request.headers.get('x-household-id') || queryHouseholdId || bodyHouseholdId;
  const memberships = await repository.getUserMemberships(user.id);

  if (!explicitHouseholdId) {
    if (memberships.length === 0) {
      return { error: errorResponse('Forbidden: No active household memberships found for user', 403) };
    }
    return { householdId: memberships[0].household_id, membership: memberships[0] };
  }

  const membership = memberships.find((m) => m.household_id === explicitHouseholdId);
  if (!membership) {
    return { error: errorResponse('Forbidden: Household isolation violation. User is not an authorized member of this household.', 403) };
  }
  return { householdId: explicitHouseholdId, membership };
}

export async function handleWorkerApi(request, env = process.env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (path === '/api/health') {
    return jsonResponse({ status: 'healthy', database: 'supabase_postgresql', timestamp: new Date().toISOString() });
  }

  if (method === 'GET' && path === '/api/auth/profiles') {
    if (!isDemoAllowed(env)) return errorResponse('Public profile listing is disabled in production', 403);
    const profiles = await repository.getAllProfiles();
    return jsonResponse({ profiles: profiles.filter((p) => p.email.endsWith('@roomsync.app')) });
  }

  let body = {};
  if (method !== 'GET' && method !== 'HEAD') {
    try {
      const text = await request.text();
      if (text) body = JSON.parse(text);
    } catch {
      return errorResponse('Invalid JSON payload');
    }
  }

  // Auth: Register
  if (method === 'POST' && path === '/api/auth/register') {
    const validation = validateRegisterInput(body);
    if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
    const { email, full_name, password } = validation.data;
    if (await repository.getProfileByEmail(email)) return errorResponse('An account with this email already exists', 409);
    const password_hash = await hashPassword(password);
    const user = await repository.createProfile({ email, full_name, password_hash });
    const { token, jti, expiresAt } = signAuthToken(user, { secret: env.JWT_SECRET });
    await repository.createSession({ userId: user.id, tokenJti: jti, expiresAt });
    const memberships = await repository.getUserMemberships(user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(user.email);
    return jsonResponse({ token, user, memberships, pendingInvitations }, 201);
  }

  // Auth: Login
  if (method === 'POST' && path === '/api/auth/login') {
    const validation = validateLoginInput(body);
    if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
    const { email, password } = validation.data;
    const userWithAuth = await repository.getProfileWithAuthByEmail(email);
    if (!userWithAuth || !(await verifyPassword(password, userWithAuth.password_hash))) {
      return errorResponse('Invalid email or password', 401);
    }
    const { password_hash, ...user } = userWithAuth;
    const { token, jti, expiresAt } = signAuthToken(user, { secret: env.JWT_SECRET });
    await repository.createSession({ userId: user.id, tokenJti: jti, expiresAt });
    const memberships = await repository.getUserMemberships(user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(user.email);
    return jsonResponse({ token, user, memberships, pendingInvitations });
  }

  // Auth: Demo Switch
  if (method === 'POST' && path === '/api/auth/demo-switch') {
    if (!isDemoAllowed(env)) return errorResponse('Demo mode is disabled in production', 403);
    const user = await repository.getProfile(body.userId);
    if (!user) return errorResponse('User not found', 404);
    const { token, jti, expiresAt } = signAuthToken(user, { secret: env.JWT_SECRET });
    await repository.createSession({ userId: user.id, tokenJti: jti, expiresAt });
    const memberships = await repository.getUserMemberships(user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(user.email);
    return jsonResponse({ token, user, memberships, pendingInvitations });
  }

  // Protected routes
  const auth = await authenticateRequest(request, env);
  if (!auth) return errorResponse('Unauthorized: Valid Bearer token is required', 401);
  const { user, decoded } = auth;

  if (method === 'POST' && path === '/api/auth/logout') {
    if (decoded?.jti) await repository.revokeSession(decoded.jti);
    return jsonResponse({ success: true });
  }

  if (method === 'GET' && path === '/api/auth/me') {
    const memberships = await repository.getUserMemberships(user.id);
    const pendingInvitations = await repository.getPendingInvitationsForEmail(user.email);
    return jsonResponse({ user, memberships, pendingInvitations });
  }

  if (path === '/api/households') {
    if (method === 'GET') return jsonResponse({ households: await repository.getUserMemberships(user.id) });
    if (method === 'POST') {
      if (!body.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
        return errorResponse('Household name must be at least 2 characters');
      }
      return jsonResponse(await repository.createHousehold({ name: body.name, currency: body.currency || 'INR', userId: user.id }), 201);
    }
  }

  if (method === 'POST' && path === '/api/households/join') {
    if (!body.joinCode) return errorResponse('Join code is required');
    try {
      return jsonResponse({ success: true, household: await repository.joinHousehold({ joinCode: body.joinCode, userId: user.id }) });
    } catch (err) {
      return errorResponse(err.message);
    }
  }

  if (method === 'POST' && path === '/api/households/invitations/accept') {
    if (!body.token) return errorResponse('Invitation token is required');
    try {
      const household = await repository.acceptInvitation({ token: body.token, userId: user.id, userEmail: user.email });
      return jsonResponse({ success: true, household });
    } catch (err) {
      return errorResponse(err.message, err.message.startsWith('Forbidden') ? 403 : 400);
    }
  }

  // Household-scoped operations (STRICT isolation check)
  const resolved = await resolveHouseholdStrict(request, user, url.searchParams.get('householdId'), body.householdId);
  if (resolved.error) return resolved.error;
  const { householdId, membership } = resolved;

  if (method === 'GET' && path === '/api/households/current') {
    const [household, members, invitations] = await Promise.all([
      repository.getHousehold(householdId),
      repository.getHouseholdMembers(householdId),
      repository.getHouseholdInvitations(householdId)
    ]);
    return jsonResponse({ household, members, myMembership: membership, invitations });
  }

  if (path === '/api/households/invitations') {
    if (method === 'GET') return jsonResponse({ invitations: await repository.getHouseholdInvitations(householdId) });
    if (method === 'POST') {
      if (membership.role !== 'admin') return errorResponse('Forbidden: Household admin privileges required', 403);
      const v = validateInvitationInput(body);
      if (!v.isValid) return errorResponse('Validation failed', 400, v.errors);
      return jsonResponse({ invitation: await repository.createInvitation({ householdId, inviterId: user.id, email: v.data.email, role: v.data.role }) }, 201);
    }
  }

  const invDelMatch = path.match(/^\/api\/households\/invitations\/([^/]+)$/);
  if (method === 'DELETE' && invDelMatch) {
    if (membership.role !== 'admin') return errorResponse('Forbidden: Household admin privileges required', 403);
    try {
      return jsonResponse({ success: true, invitation: await repository.revokeInvitation({ invitationId: invDelMatch[1], householdId }) });
    } catch (err) {
      return errorResponse(err.message, 404);
    }
  }

  const roleMatch = path.match(/^\/api\/households\/members\/([^/]+)\/role$/);
  if (method === 'PATCH' && roleMatch) {
    if (membership.role !== 'admin') return errorResponse('Forbidden: Household admin privileges required', 403);
    try {
      return jsonResponse({ success: true, membership: await repository.updateMemberRole({ householdId, targetUserId: roleMatch[1], role: body.role }) });
    } catch (err) {
      return errorResponse(err.message);
    }
  }

  const memberDelMatch = path.match(/^\/api\/households\/members\/([^/]+)$/);
  if (method === 'DELETE' && memberDelMatch) {
    const targetUserId = memberDelMatch[1];
    if (targetUserId !== user.id && membership.role !== 'admin') return errorResponse('Forbidden: Admin required', 403);
    try {
      return jsonResponse({ success: true, membership: await repository.removeHouseholdMember({ householdId, targetUserId, actorId: user.id }) });
    } catch (err) {
      return errorResponse(err.message);
    }
  }

  // Expenses
  if (path === '/api/expenses') {
    if (method === 'GET') {
      return jsonResponse({ expenses: await repository.getExpenses(householdId, { category: url.searchParams.get('category'), payerId: url.searchParams.get('payerId') }) });
    }
    if (method === 'POST') {
      const validation = validateExpenseInput(body);
      if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
      try {
        const expense = await repository.createExpense({
          householdId,
          payerId: body.payer_id,
          amountPaise: body.amount_paise,
          description: body.description,
          category: body.category || 'groceries',
          splitType: body.split_type || 'equal',
          participants: body.participants,
          customAmounts: body.custom_amounts || {},
          percentages: body.percentages || {},
          weights: body.weights || {},
          expenseDate: body.expense_date || null,
          idempotencyKey: request.headers.get('idempotency-key') || body.idempotency_key
        });
        return jsonResponse(expense, 201);
      } catch (err) {
        return errorResponse(err.message);
      }
    }
  }

  const expMatch = path.match(/^\/api\/expenses\/([^/]+)$/);
  if (expMatch) {
    if (method === 'PATCH') {
      try {
        const expense = await repository.updateExpense({
          expenseId: expMatch[1], householdId, userId: user.id, userRole: membership.role,
          payerId: body.payer_id, amountPaise: body.amount_paise, description: body.description,
          category: body.category, splitType: body.split_type, participants: body.participants,
          customAmounts: body.custom_amounts || {}, percentages: body.percentages || {}, weights: body.weights || {}
        });
        return jsonResponse({ success: true, expense });
      } catch (err) {
        return errorResponse(err.message, err.message.startsWith('Forbidden') ? 403 : 400);
      }
    }
    if (method === 'DELETE') {
      try {
        const expense = await repository.voidExpense({ expenseId: expMatch[1], householdId, userId: user.id, userRole: membership.role });
        return jsonResponse({ success: true, expense });
      } catch (err) {
        return errorResponse(err.message, err.message.startsWith('Forbidden') ? 403 : 404);
      }
    }
  }

  const voidMatch = path.match(/^\/api\/expenses\/([^/]+)\/void$/);
  if (method === 'POST' && voidMatch) {
    try {
      const expense = await repository.voidExpense({ expenseId: voidMatch[1], householdId, userId: user.id, userRole: membership.role });
      return jsonResponse({ success: true, expense });
    } catch (err) {
      return errorResponse(err.message, err.message.startsWith('Forbidden') ? 403 : 404);
    }
  }

  if (method === 'GET' && path === '/api/balances') {
    return jsonResponse(await repository.getBalances(householdId));
  }

  if (path === '/api/settlements') {
    if (method === 'GET') return jsonResponse({ settlements: await repository.getSettlements(householdId) });
    if (method === 'POST') {
      const validation = validateSettlementInput(body);
      if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
      try {
        const settlement = await repository.recordSettlement({
          householdId, senderId: body.sender_id, recipientId: body.recipient_id,
          amountPaise: body.amount_paise, notes: body.notes || '', recordedBy: user.id,
          idempotencyKey: request.headers.get('idempotency-key') || body.idempotency_key
        });
        return jsonResponse(settlement, 201);
      } catch (err) {
        return errorResponse(err.message);
      }
    }
  }

  if (path === '/api/shopping/lists') {
    if (method === 'GET') return jsonResponse({ lists: await repository.getShoppingLists(householdId) });
    if (method === 'POST') {
      if (!body.name?.trim()) return errorResponse('List name is required');
      return jsonResponse(await repository.createShoppingList({ householdId, name: body.name, createdBy: user.id }), 201);
    }
  }

  if (path === '/api/shopping') {
    if (method === 'GET') {
      return jsonResponse({ items: await repository.getShoppingItems(householdId, { status: url.searchParams.get('status'), listId: url.searchParams.get('listId') }) });
    }
    if (method === 'POST') {
      const validation = validateShoppingItemInput(body);
      if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
      return jsonResponse(await repository.addShoppingItem({
        householdId, listId: body.list_id || null, itemName: body.item_name,
        quantity: body.quantity || '1', category: body.category || 'groceries',
        assignedTo: body.assigned_to || null, addedBy: user.id
      }), 201);
    }
  }

  const shoppingItemMatch = path.match(/^\/api\/shopping\/([^/]+)$/);
  if (shoppingItemMatch) {
    if (method === 'PATCH') {
      try {
        const item = await repository.updateShoppingItem({
          itemId: shoppingItemMatch[1], householdId, status: body.status,
          quantity: body.quantity, item_name: body.item_name, assigned_to: body.assigned_to, purchasedBy: user.id
        });
        return jsonResponse({ success: true, item });
      } catch (err) {
        return errorResponse(err.message);
      }
    }
    if (method === 'DELETE') {
      try {
        return jsonResponse(await repository.deleteShoppingItem({ itemId: shoppingItemMatch[1], householdId, actorId: user.id }));
      } catch (err) {
        return errorResponse(err.message, 404);
      }
    }
  }

  const shoppingConvertMatch = path.match(/^\/api\/shopping\/([^/]+)\/convert-to-expense$/);
  if (method === 'POST' && shoppingConvertMatch) {
    if (!body.amount_paise || !Number.isInteger(body.amount_paise) || body.amount_paise <= 0) {
      return errorResponse('Valid amount_paise is required');
    }
    try {
      return jsonResponse(await repository.convertShoppingToExpense({
        itemId: shoppingConvertMatch[1], householdId, payerId: user.id,
        amountPaise: body.amount_paise, participants: body.participants
      }), 201);
    } catch (err) {
      return errorResponse(err.message);
    }
  }

  if (method === 'GET' && path === '/api/chores/history') {
    return jsonResponse({ history: await repository.getChoreHistory(householdId) });
  }

  if (path === '/api/chores') {
    if (method === 'GET') {
      const [chores, history] = await Promise.all([repository.getChores(householdId), repository.getChoreHistory(householdId)]);
      return jsonResponse({ chores, history });
    }
    if (method === 'POST') {
      const validation = validateChoreInput(body);
      if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
      return jsonResponse(await repository.createChore({
        householdId, title: body.title, description: body.description || '',
        assignedTo: body.assigned_to || null, dueDate: body.due_date,
        recurrence: body.recurrence || 'daily', actorId: user.id
      }), 201);
    }
  }

  const choreMatch = path.match(/^\/api\/chores\/([^/]+)$/);
  if (choreMatch) {
    if (method === 'PATCH') {
      try {
        return jsonResponse({ success: true, chore: await repository.updateChore({ choreId: choreMatch[1], householdId, updates: body, actorId: user.id }) });
      } catch (err) {
        return errorResponse(err.message);
      }
    }
    if (method === 'DELETE') {
      try {
        return jsonResponse(await repository.deleteChore({ choreId: choreMatch[1], householdId }));
      } catch (err) {
        return errorResponse(err.message, 404);
      }
    }
  }

  const choreCompleteMatch = path.match(/^\/api\/chores\/([^/]+)\/complete$/);
  if (method === 'POST' && choreCompleteMatch) {
    try {
      return jsonResponse({ success: true, chore: await repository.completeChore({ choreId: choreCompleteMatch[1], householdId, completedBy: user.id }) });
    } catch (err) {
      return errorResponse(err.message);
    }
  }

  if (path === '/api/bills') {
    if (method === 'GET') return jsonResponse({ bills: await repository.getBills(householdId) });
    if (method === 'POST') {
      const validation = validateBillInput(body);
      if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
      return jsonResponse(await repository.createBill({
        householdId, title: body.title, amountPaise: body.amount_paise,
        dueDate: body.due_date, responsibleMemberId: body.responsible_member_id || user.id,
        isRecurring: !!body.is_recurring, recurrenceInterval: body.recurrence_interval || 'monthly',
        customIntervalDays: body.custom_interval_days || null, actorId: user.id
      }), 201);
    }
  }

  const billMatch = path.match(/^\/api\/bills\/([^/]+)$/);
  if (billMatch) {
    if (method === 'PATCH') {
      try {
        return jsonResponse({ success: true, bill: await repository.updateBill({ billId: billMatch[1], householdId, updates: body }) });
      } catch (err) {
        return errorResponse(err.message);
      }
    }
    if (method === 'DELETE') {
      try {
        return jsonResponse(await repository.deleteBill({ billId: billMatch[1], householdId }));
      } catch (err) {
        return errorResponse(err.message, 404);
      }
    }
  }

  const billPayMatch = path.match(/^\/api\/bills\/([^/]+)\/pay$/);
  if (method === 'POST' && billPayMatch) {
    try {
      return jsonResponse(await repository.payBill({ billId: billPayMatch[1], householdId, payerId: user.id, participants: body.participants }));
    } catch (err) {
      return errorResponse(err.message);
    }
  }

  if (path === '/api/polls') {
    if (method === 'GET') return jsonResponse({ polls: await repository.getPolls(householdId, user.id) });
    if (method === 'POST') {
      const validation = validatePollInput(body);
      if (!validation.isValid) return errorResponse('Validation failed', 400, validation.errors);
      return jsonResponse(await repository.createPoll({
        householdId, question: body.question, options: body.options,
        createdBy: user.id, expiresAt: body.expires_at
      }), 201);
    }
  }

  const pollVoteMatch = path.match(/^\/api\/polls\/([^/]+)\/vote$/);
  if (method === 'POST' && pollVoteMatch) {
    if (!body.optionId) return errorResponse('optionId is required');
    try {
      await repository.votePoll({ pollId: pollVoteMatch[1], optionId: body.optionId, userId: user.id, householdId });
      return jsonResponse({ success: true });
    } catch (err) {
      return errorResponse(err.message, err.statusCode || 400);
    }
  }

  const pollCloseMatch = path.match(/^\/api\/polls\/([^/]+)\/close$/);
  if (method === 'POST' && pollCloseMatch) {
    try {
      return jsonResponse({ success: true, poll: await repository.closePoll({ pollId: pollCloseMatch[1], householdId }) });
    } catch (err) {
      return errorResponse(err.message, 404);
    }
  }

  if (method === 'GET' && path === '/api/notifications') {
    const unreadOnly = url.searchParams.get('unreadOnly') === 'true';
    const limit = parseInt(url.searchParams.get('limit') || '30', 10);
    return jsonResponse(await repository.getNotifications(user.id, householdId, { unreadOnly, limit }));
  }

  const notifReadMatch = path.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (method === 'PATCH' && notifReadMatch) {
    try {
      return jsonResponse({ success: true, notification: await repository.markNotificationRead({ notificationId: notifReadMatch[1], userId: user.id }) });
    } catch (err) {
      return errorResponse(err.message, 404);
    }
  }

  if (method === 'POST' && path === '/api/notifications/read-all') {
    return jsonResponse(await repository.markAllNotificationsRead({ userId: user.id, householdId }));
  }

  if (method === 'GET' && path === '/api/activity') {
    const limit = parseInt(url.searchParams.get('limit') || '20', 10);
    return jsonResponse({ activity: await repository.getActivity(householdId, limit) });
  }

  if (method === 'GET' && path === '/api/analytics') {
    return jsonResponse(await repository.getAnalytics(householdId));
  }

  return errorResponse(`Endpoint not found: ${method} ${path}`, 404);
}
