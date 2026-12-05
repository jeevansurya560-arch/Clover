/**
 * RoomSync Shared Domain Constants and Events
 */

export const CURRENCY = {
  CODE: 'INR',
  SYMBOL: '₹',
  PAISE_PER_RUPEE: 100
};

export const SPLIT_TYPES = {
  EQUAL: 'equal',
  CUSTOM: 'custom',
  PERCENTAGE: 'percentage',
  WEIGHTED: 'weighted'
};

export const EXPENSE_CATEGORIES = [
  { id: 'groceries', name: 'Groceries', icon: 'shopping-bag' },
  { id: 'utilities', name: 'Utilities', icon: 'zap' },
  { id: 'rent', name: 'Rent', icon: 'home' },
  { id: 'food', name: 'Food & Dining', icon: 'utensils' },
  { id: 'household', name: 'Household', icon: 'box' },
  { id: 'entertainment', name: 'Entertainment', icon: 'film' },
  { id: 'other', name: 'Other', icon: 'tag' }
];

export const CHORE_RECURRENCE = {
  NONE: 'none',
  DAILY: 'daily',
  WEEKLY: 'weekly',
  BIWEEKLY: 'biweekly',
  MONTHLY: 'monthly'
};

export const BILL_RECURRENCE = {
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  CUSTOM: 'custom'
};

export const EVENT_TYPES = {
  EXPENSE_CREATED: 'expense:created',
  EXPENSE_UPDATED: 'expense:updated',
  EXPENSE_DELETED: 'expense:deleted',
  EXPENSE_VOIDED: 'expense:deleted',
  SETTLEMENT_COMPLETED: 'settlement:completed',
  SETTLEMENT_RECORDED: 'settlement:completed',
  BILL_CREATED: 'bill:updated',
  BILL_UPDATED: 'bill:updated',
  BILL_PAID: 'bill:updated',
  SHOPPING_ITEM_ADDED: 'shopping:item-added',
  SHOPPING_ITEM_UPDATED: 'shopping:item-updated',
  SHOPPING_ITEM_DELETED: 'shopping:item-updated',
  SHOPPING_CONVERTED: 'expense:created',
  CHORE_CREATED: 'chore:assigned',
  CHORE_ASSIGNED: 'chore:assigned',
  CHORE_UPDATED: 'chore:assigned',
  CHORE_COMPLETED: 'chore:completed',
  CHORE_ROTATED: 'chore:assigned',
  POLL_CREATED: 'poll:created',
  POLL_VOTED: 'poll:voted',
  POLL_CLOSED: 'poll:voted',
  NOTIFICATION_CREATED: 'notification:created',
  MEMBER_INVITED: 'household:member-invited',
  MEMBER_JOINED: 'household:member-joined',
  MEMBER_REMOVED: 'household:member-removed',
  HOUSEHOLD_UPDATED: 'household:updated'
};

export const ROLES = {
  ADMIN: 'admin',
  MEMBER: 'member'
};
