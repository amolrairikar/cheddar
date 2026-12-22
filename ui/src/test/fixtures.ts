import type { Category, Transaction } from '@/lib/transactions'

let nextId = 1

/** A transaction needing review, with every field set so a test overrides only what it checks. */
export const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: nextId++,
  original_merchant: 'Whole Foods',
  original_amount: '-54.20',
  merchant: 'Whole Foods',
  amount: '-54.20',
  original_account_name: 'Chase Sapphire',
  friendly_account_name: null,
  transaction_timestamp: '2026-12-19T15:00:00+00:00',
  transaction_date: '2026-12-19',
  category: 'Groceries',
  transaction_type: 'Expense',
  tags: [],
  notes: null,
  reviewed: false,
  manual: false,
  deleted_at: null,
  split_group_id: null,
  recurrence: null,
  recurring_transaction_id: null,
  pinned_fields: [],
  applied_rules: [],
  ...over,
})

export const category = (name: string, group: Category['group'], over: Partial<Category> = {}): Category => ({
  name,
  color: '#3366cc',
  group,
  transaction_count: 0,
  ...over,
})

export const CATEGORIES: Category[] = [
  category('Dining', 'Expenses'),
  category('Groceries', 'Expenses'),
  category('Shopping', 'Expenses'),
  category('Paycheck', 'Income'),
  category('Bonus', 'Income'),
]

import type { Rule } from '@/lib/rules'

let nextRuleId = 1

/** A rule that sets a category on transactions whose merchant contains text. */
export const rule = (over: Partial<Rule> = {}): Rule => ({
  id: nextRuleId++,
  name: 'Coffee',
  position: 1,
  enabled: true,
  conditions: [{ field: 'merchant', operator: 'contains', value: 'starbucks' }],
  actions: { fields: { category: 'Dining' } },
  matched_count: 3,
  ...over,
})
