/**
 * Shared Zod Validation Schemas & Request Validation Helpers
 */
import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128)
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required')
});

export const householdSchema = z.object({
  name: z.string().trim().min(2, 'Household name must be at least 2 characters').max(80),
  currency: z.string().trim().min(3).max(5).default('INR')
});

export const invitationSchema = z.object({
  email: z.string().trim().email('Valid invitee email is required'),
  role: z.enum(['admin', 'member']).default('member')
});

export const expenseSchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(140),
  amount_paise: z.number().int('Amount in paise must be an integer').positive('Amount in paise must be positive'),
  payer_id: z.string().min(1, 'Payer ID is required'),
  category: z.string().trim().min(1).default('groceries'),
  split_type: z.enum(['equal', 'custom', 'percentage', 'weighted']).default('equal'),
  participants: z.array(z.string().min(1)).min(1, 'At least one participant is required'),
  custom_amounts: z.record(z.string(), z.number().int().nonnegative()).optional(),
  percentages: z.record(z.string(), z.number().nonnegative()).optional(),
  weights: z.record(z.string(), z.number().nonnegative()).optional(),
  expense_date: z.string().optional()
});

export const settlementSchema = z.object({
  sender_id: z.string().min(1, 'Sender ID is required'),
  recipient_id: z.string().min(1, 'Recipient ID is required'),
  amount_paise: z.number().int('Amount in paise must be an integer').positive('Amount in paise must be positive'),
  notes: z.string().max(240).optional()
}).refine((d) => d.sender_id !== d.recipient_id, {
  message: 'Sender and recipient cannot be the same person',
  path: ['recipient_id']
});

export const shoppingListSchema = z.object({
  name: z.string().trim().min(1, 'List name is required').max(80)
});

export const shoppingItemSchema = z.object({
  item_name: z.string().trim().min(1, 'Item name is required').max(120),
  quantity: z.string().trim().min(1).max(40).default('1'),
  category: z.string().trim().default('groceries'),
  assigned_to: z.string().nullable().optional(),
  list_id: z.string().nullable().optional()
});

export const choreSchema = z.object({
  title: z.string().trim().min(1, 'Chore title is required').max(120),
  description: z.string().max(300).optional(),
  assigned_to: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  recurrence: z.enum(['none', 'daily', 'weekly', 'biweekly', 'monthly']).default('daily')
});

export const billSchema = z.object({
  title: z.string().trim().min(1, 'Bill title is required').max(120),
  amount_paise: z.number().int().positive('Bill amount must be a positive integer'),
  due_date: z.string().min(1, 'Due date is required'),
  responsible_member_id: z.string().nullable().optional(),
  is_recurring: z.boolean().optional().default(false),
  recurrence_interval: z.enum(['weekly', 'monthly', 'custom']).optional().default('monthly'),
  custom_interval_days: z.number().int().positive().max(365).nullable().optional()
});

export const pollSchema = z.object({
  question: z.string().trim().min(1, 'Poll question is required').max(200),
  options: z.array(z.string().trim().min(1)).min(2, 'At least two options are required').max(10),
  expires_at: z.string().nullable().optional()
});

function formatZodResult(schema, data) {
  const parsed = schema.safeParse(data || {});
  if (parsed.success) {
    return { isValid: true, errors: [], data: parsed.data };
  }
  return {
    isValid: false,
    errors: parsed.error.issues.map((i) => i.message)
  };
}

export function validateExpenseInput(data) {
  return formatZodResult(expenseSchema, data);
}

export function validateSettlementInput(data) {
  return formatZodResult(settlementSchema, data);
}

export function validateShoppingItemInput(data) {
  return formatZodResult(shoppingItemSchema, data);
}

export function validateChoreInput(data) {
  return formatZodResult(choreSchema, data);
}

export function validateBillInput(data) {
  return formatZodResult(billSchema, data);
}

export function validatePollInput(data) {
  return formatZodResult(pollSchema, data);
}

export function validateRegisterInput(data) {
  return formatZodResult(registerSchema, data);
}

export function validateLoginInput(data) {
  return formatZodResult(loginSchema, data);
}

export function validateInvitationInput(data) {
  return formatZodResult(invitationSchema, data);
}
