import crypto from 'node:crypto';

const now = Date.now();
const day = 24 * 60 * 60 * 1000;

// Precomputed scrypt hash for demo password "RoomSync@2026"
const demoSalt = '0123456789abcdef0123456789abcdef';
const demoDerived = crypto.scryptSync('RoomSync@2026', demoSalt, 64).toString('hex');
export const DEMO_PASSWORD_HASH = `scrypt$${demoSalt}$${demoDerived}`;

export function createInitialMemoryStore() {
  return {
    profiles: [
      {
        id: '00000000-0000-0000-0000-000000000001',
        email: 'aman@roomsync.app',
        full_name: 'Aman',
        avatar_url: 'avatar-aman',
        password_hash: DEMO_PASSWORD_HASH,
        created_at: new Date(now - 30 * day).toISOString()
      },
      {
        id: '00000000-0000-0000-0000-000000000002',
        email: 'riya@roomsync.app',
        full_name: 'Riya',
        avatar_url: 'avatar-riya',
        password_hash: DEMO_PASSWORD_HASH,
        created_at: new Date(now - 30 * day).toISOString()
      },
      {
        id: '00000000-0000-0000-0000-000000000003',
        email: 'you@roomsync.app',
        full_name: 'You (Alex)',
        avatar_url: 'avatar-you',
        password_hash: DEMO_PASSWORD_HASH,
        created_at: new Date(now - 30 * day).toISOString()
      }
    ],
    user_sessions: [],
    households: [
      {
        id: '11111111-1111-1111-1111-111111111111',
        name: 'DreamHouse',
        currency: 'INR',
        join_code: 'DREAM2026',
        created_by: '00000000-0000-0000-0000-000000000003',
        created_at: new Date(now - 30 * day).toISOString()
      }
    ],
    memberships: [
      {
        id: '22222222-2222-2222-2222-222222222201',
        household_id: '11111111-1111-1111-1111-111111111111',
        user_id: '00000000-0000-0000-0000-000000000001',
        role: 'member',
        status: 'active',
        joined_at: new Date(now - 29 * day).toISOString()
      },
      {
        id: '22222222-2222-2222-2222-222222222202',
        household_id: '11111111-1111-1111-1111-111111111111',
        user_id: '00000000-0000-0000-0000-000000000002',
        role: 'member',
        status: 'active',
        joined_at: new Date(now - 29 * day).toISOString()
      },
      {
        id: '22222222-2222-2222-2222-222222222203',
        household_id: '11111111-1111-1111-1111-111111111111',
        user_id: '00000000-0000-0000-0000-000000000003',
        role: 'admin',
        status: 'active',
        joined_at: new Date(now - 30 * day).toISOString()
      }
    ],
    invitations: [],
    expenses: [
      {
        id: '33333333-3333-3333-3333-333333333301',
        household_id: '11111111-1111-1111-1111-111111111111',
        payer_id: '00000000-0000-0000-0000-000000000001',
        amount_paise: 120000,
        description: 'Pizza Night',
        category: 'food',
        split_type: 'equal',
        expense_date: new Date(now - 2 * day).toISOString(),
        idempotency_key: null,
        version: 1,
        is_void: false,
        deleted_at: null,
        created_at: new Date(now - 2 * day).toISOString()
      },
      {
        id: '33333333-3333-3333-3333-333333333302',
        household_id: '11111111-1111-1111-1111-111111111111',
        payer_id: '00000000-0000-0000-0000-000000000002',
        amount_paise: 85000,
        description: 'Groceries',
        category: 'groceries',
        split_type: 'equal',
        expense_date: new Date(now - 4 * day).toISOString(),
        idempotency_key: null,
        version: 1,
        is_void: false,
        deleted_at: null,
        created_at: new Date(now - 4 * day).toISOString()
      },
      {
        id: '33333333-3333-3333-3333-333333333303',
        household_id: '11111111-1111-1111-1111-111111111111',
        payer_id: '00000000-0000-0000-0000-000000000003',
        amount_paise: 120000,
        description: 'Electricity Bill',
        category: 'utilities',
        split_type: 'equal',
        expense_date: new Date(now - 7 * day).toISOString(),
        idempotency_key: null,
        version: 1,
        is_void: false,
        deleted_at: null,
        created_at: new Date(now - 7 * day).toISOString()
      }
    ],
    expense_shares: [
      { id: '44444444-4444-4444-4444-444444444401', expense_id: '33333333-3333-3333-3333-333333333301', user_id: '00000000-0000-0000-0000-000000000001', share_paise: 40000 },
      { id: '44444444-4444-4444-4444-444444444402', expense_id: '33333333-3333-3333-3333-333333333301', user_id: '00000000-0000-0000-0000-000000000002', share_paise: 40000 },
      { id: '44444444-4444-4444-4444-444444444403', expense_id: '33333333-3333-3333-3333-333333333301', user_id: '00000000-0000-0000-0000-000000000003', share_paise: 40000 },
      { id: '44444444-4444-4444-4444-444444444404', expense_id: '33333333-3333-3333-3333-333333333302', user_id: '00000000-0000-0000-0000-000000000001', share_paise: 28334 },
      { id: '44444444-4444-4444-4444-444444444405', expense_id: '33333333-3333-3333-3333-333333333302', user_id: '00000000-0000-0000-0000-000000000002', share_paise: 28333 },
      { id: '44444444-4444-4444-4444-444444444406', expense_id: '33333333-3333-3333-3333-333333333302', user_id: '00000000-0000-0000-0000-000000000003', share_paise: 28333 },
      { id: '44444444-4444-4444-4444-444444444407', expense_id: '33333333-3333-3333-3333-333333333303', user_id: '00000000-0000-0000-0000-000000000001', share_paise: 40000 },
      { id: '44444444-4444-4444-4444-444444444408', expense_id: '33333333-3333-3333-3333-333333333303', user_id: '00000000-0000-0000-0000-000000000002', share_paise: 40000 },
      { id: '44444444-4444-4444-4444-444444444409', expense_id: '33333333-3333-3333-3333-333333333303', user_id: '00000000-0000-0000-0000-000000000003', share_paise: 40000 }
    ],
    settlements: [],
    shopping_lists: [
      {
        id: '55555555-5555-5555-5555-555555555500',
        household_id: '11111111-1111-1111-1111-111111111111',
        name: 'Weekly Pantry',
        created_by: '00000000-0000-0000-0000-000000000003',
        is_archived: false,
        created_at: new Date(now - 5 * day).toISOString()
      }
    ],
    shopping_items: [
      { id: '55555555-5555-5555-5555-555555555501', household_id: '11111111-1111-1111-1111-111111111111', list_id: '55555555-5555-5555-5555-555555555500', item_name: 'Milk', quantity: '2 packs', category: 'groceries', assigned_to: '00000000-0000-0000-0000-000000000001', added_by: '00000000-0000-0000-0000-000000000002', status: 'pending', created_at: new Date(now - 1 * day).toISOString() },
      { id: '55555555-5555-5555-5555-555555555502', household_id: '11111111-1111-1111-1111-111111111111', list_id: '55555555-5555-5555-5555-555555555500', item_name: 'Bread', quantity: '1 loaf', category: 'groceries', assigned_to: '00000000-0000-0000-0000-000000000002', added_by: '00000000-0000-0000-0000-000000000003', status: 'pending', created_at: new Date(now - 1 * day).toISOString() },
      { id: '55555555-5555-5555-5555-555555555503', household_id: '11111111-1111-1111-1111-111111111111', list_id: '55555555-5555-5555-5555-555555555500', item_name: 'Eggs', quantity: '12 pcs', category: 'groceries', assigned_to: '00000000-0000-0000-0000-000000000003', added_by: '00000000-0000-0000-0000-000000000001', status: 'pending', created_at: new Date(now - 1 * day).toISOString() },
      { id: '55555555-5555-5555-5555-555555555504', household_id: '11111111-1111-1111-1111-111111111111', list_id: '55555555-5555-5555-5555-555555555500', item_name: 'Vegetables', quantity: '1 kg', category: 'groceries', assigned_to: '00000000-0000-0000-0000-000000000001', added_by: '00000000-0000-0000-0000-000000000002', status: 'pending', created_at: new Date(now - 1 * day).toISOString() }
    ],
    chores: [
      { id: '66666666-6666-6666-6666-666666666601', household_id: '11111111-1111-1111-1111-111111111111', title: 'Clean Kitchen', description: 'Counters, dishes, and floor mop', assigned_to: '00000000-0000-0000-0000-000000000002', due_date: new Date(now + 4 * 60 * 60 * 1000).toISOString(), recurrence: 'daily', status: 'pending', created_at: new Date(now - 1 * day).toISOString() },
      { id: '66666666-6666-6666-6666-666666666602', household_id: '11111111-1111-1111-1111-111111111111', title: 'Take Out Garbage', description: 'Sort recyclables and trash bags', assigned_to: '00000000-0000-0000-0000-000000000001', due_date: new Date(now + 5 * 60 * 60 * 1000).toISOString(), recurrence: 'daily', status: 'pending', created_at: new Date(now - 1 * day).toISOString() }
    ],
    chore_rotations: [
      { id: '66666666-6666-6666-6666-666666666699', household_id: '11111111-1111-1111-1111-111111111111', chore_id: '66666666-6666-6666-6666-666666666601', rotation_order: ['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003'], current_index: 1 }
    ],
    chore_assignments: [],
    bills: [
      { id: '77777777-7777-7777-7777-777777777701', household_id: '11111111-1111-1111-1111-111111111111', title: 'Internet', amount_paise: 89900, due_date: new Date(now + 3 * day).toISOString(), responsible_member_id: '00000000-0000-0000-0000-000000000001', status: 'upcoming', is_recurring: true, recurrence_interval: 'monthly', custom_interval_days: null, created_at: new Date(now - 1 * day).toISOString() },
      { id: '77777777-7777-7777-7777-777777777702', household_id: '11111111-1111-1111-1111-111111111111', title: 'Electricity', amount_paise: 120000, due_date: new Date(now + 6 * day).toISOString(), responsible_member_id: '00000000-0000-0000-0000-000000000003', status: 'upcoming', is_recurring: true, recurrence_interval: 'monthly', custom_interval_days: null, created_at: new Date(now - 1 * day).toISOString() },
      { id: '77777777-7777-7777-7777-777777777703', household_id: '11111111-1111-1111-1111-111111111111', title: 'Rent', amount_paise: 800000, due_date: new Date(now + 9 * day).toISOString(), responsible_member_id: '00000000-0000-0000-0000-000000000002', status: 'upcoming', is_recurring: true, recurrence_interval: 'monthly', custom_interval_days: null, created_at: new Date(now - 1 * day).toISOString() }
    ],
    bill_payments: [],
    polls: [
      { id: '88888888-8888-8888-8888-888888888801', household_id: '11111111-1111-1111-1111-111111111111', question: 'What should we buy next?', created_by: '00000000-0000-0000-0000-000000000003', expires_at: new Date(now + 2 * day).toISOString(), status: 'active', created_at: new Date(now - 1 * day).toISOString() }
    ],
    poll_options: [
      { id: '88888888-8888-8888-8888-888888888811', poll_id: '88888888-8888-8888-8888-888888888801', text: 'New Sofa', votes_count: 2 },
      { id: '88888888-8888-8888-8888-888888888812', poll_id: '88888888-8888-8888-8888-888888888801', text: 'Gaming Chair', votes_count: 1 }
    ],
    poll_votes: [],
    household_events: [
      { id: '99999999-9999-9999-9999-999999999901', household_id: '11111111-1111-1111-1111-111111111111', actor_id: '00000000-0000-0000-0000-000000000002', event_type: 'expense:created', description: 'Riya added ₹1,200 expense', entity_type: 'expense', entity_id: '33333333-3333-3333-3333-333333333301', metadata: { amountPaise: 120000, description: 'Pizza Night' }, created_at: new Date(now - 2 * 60 * 1000).toISOString() },
      { id: '99999999-9999-9999-9999-999999999902', household_id: '11111111-1111-1111-1111-111111111111', actor_id: '00000000-0000-0000-0000-000000000003', event_type: 'chore:completed', description: 'You completed Clean Kitchen', entity_type: 'chore', entity_id: '66666666-6666-6666-6666-666666666601', metadata: null, created_at: new Date(now - 2 * 60 * 1000).toISOString() },
      { id: '99999999-9999-9999-9999-999999999903', household_id: '11111111-1111-1111-1111-111111111111', actor_id: '00000000-0000-0000-0000-000000000001', event_type: 'chore:completed', description: 'Aman completed Take Out Garbage', entity_type: 'chore', entity_id: '66666666-6666-6666-6666-666666666602', metadata: null, created_at: new Date(now - 2 * 60 * 1000).toISOString() }
    ],
    notifications: [
      {
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
        household_id: '11111111-1111-1111-1111-111111111111',
        user_id: '00000000-0000-0000-0000-000000000003',
        type: 'bill_reminder',
        title: 'Upcoming Bill: Internet',
        message: 'Internet (₹899) is due in 3 days.',
        entity_type: 'bill',
        entity_id: '77777777-7777-7777-7777-777777777701',
        is_read: false,
        read_at: null,
        created_at: new Date(now - 60 * 60 * 1000).toISOString()
      }
    ],
    outbox_events: [],
    monthly_budgets: [
      { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', household_id: '11111111-1111-1111-1111-111111111111', month: new Date().toISOString().slice(0, 7), budget_paise: 3000000 }
    ]
  };
}

export const memoryStore = createInitialMemoryStore();
