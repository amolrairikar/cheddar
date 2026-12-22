import { formatCents } from './format'
import { request, signedValue, type AppliedRule, type Transaction } from './transactions'

// ---- API shapes ----

export type Condition =
  | { field: 'merchant'; operator: 'contains' | 'equals'; value: string }
  | { field: 'amount'; operator: 'equals' | 'at_least' | 'at_most'; value: string }
  | { field: 'amount'; operator: 'between'; min: string; max: string }
  | { field: 'account'; operator: 'is'; value: string }
  | { field: 'type'; operator: 'is'; value: 'Income' | 'Expense' }

export interface FieldActions {
  category?: string
  merchant?: string
  tags?: string[]
  transaction_type?: 'Income' | 'Expense'
  reviewed?: true
  notes?: string
}

export type SplitPart = { percent: string; category: string | null } | { remainder: true; category: string | null }

export type Actions = { fields: FieldActions } | { split: SplitPart[] }

export interface Rule {
  id: number
  name: string
  position: number
  enabled: boolean
  conditions: Condition[]
  actions: Actions
  /** Active transactions the conditions match, whether or not the rule is on. */
  matched_count: number
}

/** What saving applied: transactions changed or created, and ones a split rule left unsplit (reviewed or already split). */
export interface RuleResult {
  changed: number
  skipped: number
}

/** One field a previewed rule would change. Tags are lists; a split's `after` is its number of parts. */
export interface PreviewChange {
  field: 'merchant' | 'category' | 'transaction_type' | 'notes' | 'tags' | 'reviewed' | 'split'
  before: string | boolean | string[] | null
  after: string | boolean | number | string[] | null
}

export interface PreviewSample extends Transaction {
  outcome: 'changes' | 'unchanged' | 'skipped'
  changes: PreviewChange[]
}

/** Every match is counted once: it would change, already has the result, or is skipped. */
export interface Preview {
  matched: number
  would_change: number
  unchanged: number
  skipped: number
  sample: PreviewSample[]
}

export interface RulePayload {
  conditions: Condition[]
  actions: Actions
}

export const MAX_CONDITIONS = 10
export const MAX_PARTS = 20

// ---- requests ----

export async function fetchRules(signal?: AbortSignal): Promise<Rule[]> {
  const body = await request<{ rules: Rule[] }>('rules', '/rules', { signal })
  return body.rules
}

export function createRule(
  body: RulePayload & { name: string; enabled?: boolean; position?: number },
): Promise<{ rule: Rule; result: RuleResult }> {
  return request('create rule', '/rules', { method: 'POST', json: body })
}

export type RulePatch = Partial<RulePayload & { name: string; enabled: boolean }>

export function patchRule(id: number, patch: RulePatch): Promise<{ rule: Rule; result: RuleResult }> {
  return request('update rule', `/rules/${id}`, { method: 'PATCH', json: patch })
}

/** Delete a rule; its changes are undone, or with `keepChanges` left in place as the user's own. */
export function deleteRule(id: number, keepChanges: boolean): Promise<{ changed: number }> {
  return request('delete rule', `/rules/${id}${keepChanges ? '?keep_changes=true' : ''}`, {
    method: 'DELETE',
  })
}

export async function reorderRules(ids: number[]): Promise<Rule[]> {
  const body = await request<{ rules: Rule[] }>('reorder rules', '/rules/order', {
    method: 'PUT',
    json: { ids },
  })
  return body.rules
}

export function previewRule(
  body: RulePayload & { rule_id?: number },
  signal?: AbortSignal,
): Promise<Preview> {
  return request('preview rule', '/rules/preview', { method: 'POST', json: body, signal })
}

// ---- drafts: what a form edits ----

export type ConditionField = Condition['field']

export interface ConditionDraft {
  key: number
  field: ConditionField
  operator: string
  /** The value, or the minimum of a "between". */
  value: string
  /** The maximum of a "between". */
  max: string
}

export interface FieldsDraft {
  category: { on: boolean; value: string }
  merchant: { on: boolean; value: string }
  tags: { on: boolean; value: string[] }
  transaction_type: { on: boolean; value: 'Income' | 'Expense' }
  reviewed: { on: boolean }
  notes: { on: boolean; value: string }
}

export interface PartDraft {
  key: number
  percent: string
  /** Only the last part can be the remainder. */
  remainder: boolean
  /** A category name, or '' for none. */
  category: string
}

export interface RuleDraft {
  name: string
  conditions: ConditionDraft[]
  mode: 'fields' | 'split'
  fields: FieldsDraft
  parts: PartDraft[]
}

export const OPERATORS: Record<ConditionField, { value: string; label: string }[]> = {
  merchant: [
    { value: 'contains', label: 'contains' },
    { value: 'equals', label: 'equals' },
  ],
  amount: [
    { value: 'equals', label: 'equals' },
    { value: 'between', label: 'between' },
    { value: 'at_least', label: 'at least' },
    { value: 'at_most', label: 'at most' },
  ],
  account: [{ value: 'is', label: 'is' }],
  type: [{ value: 'is', label: 'is' }],
}

export const FIELD_LABELS: Record<ConditionField, string> = {
  merchant: 'Merchant',
  amount: 'Amount',
  account: 'Account',
  type: 'Type',
}

let nextKey = 1
const key = () => nextKey++

export function newCondition(field: ConditionField = 'merchant'): ConditionDraft {
  return {
    key: key(),
    field,
    operator: OPERATORS[field][0].value,
    value: field === 'type' ? 'Expense' : '',
    max: '',
  }
}

export const newPart = (percent = '', remainder = false): PartDraft => ({
  key: key(),
  percent,
  remainder,
  category: '',
})

export const noFields = (): FieldsDraft => ({
  category: { on: false, value: '' },
  merchant: { on: false, value: '' },
  tags: { on: false, value: [] },
  transaction_type: { on: false, value: 'Expense' },
  reviewed: { on: false },
  notes: { on: false, value: '' },
})

export function emptyDraft(): RuleDraft {
  return {
    name: '',
    conditions: [newCondition()],
    mode: 'fields',
    fields: noFields(),
    parts: [newPart('50'), newPart('50')],
  }
}

function conditionDraft(c: Condition): ConditionDraft {
  const base = { key: key(), field: c.field, operator: c.operator, max: '' }
  if (c.field === 'amount' && c.operator === 'between') return { ...base, value: c.min, max: c.max }
  return { ...base, value: (c as { value: string }).value }
}

/** The draft that edits an existing rule. */
export function draftOf(rule: { name: string; conditions: Condition[]; actions: Actions }): RuleDraft {
  const draft = emptyDraft()
  draft.name = rule.name
  draft.conditions = rule.conditions.map(conditionDraft)
  if ('split' in rule.actions) {
    draft.mode = 'split'
    draft.parts = rule.actions.split.map((part) => ({
      key: key(),
      percent: 'percent' in part ? part.percent : '',
      remainder: 'remainder' in part,
      category: part.category ?? '',
    }))
    return draft
  }
  const f = rule.actions.fields
  draft.fields = {
    category: { on: f.category !== undefined, value: f.category ?? '' },
    merchant: { on: f.merchant !== undefined, value: f.merchant ?? '' },
    tags: { on: f.tags !== undefined, value: f.tags ?? [] },
    transaction_type: { on: f.transaction_type !== undefined, value: f.transaction_type ?? 'Expense' },
    reviewed: { on: f.reviewed !== undefined },
    notes: { on: f.notes !== undefined, value: f.notes ?? '' },
  }
  return draft
}

// ---- from a transaction ----

/** The fields of an edited transaction a rule could repeat, in the order shown. Reviewing alone is not one. */
const RULE_ABLE = ['merchant', 'category', 'transaction_type', 'notes', 'tags'] as const

/** The edited fields (by hand) that a rule could repeat; empty for a transaction in a split. */
export function editedFields(t: Transaction): string[] {
  if (t.split_group_id !== null) return []
  return RULE_ABLE.filter((f) => t.pinned_fields.includes(f))
}

const FIELD_WORDS: Record<string, string> = {
  merchant: 'merchant',
  category: 'category',
  transaction_type: 'type',
  notes: 'notes',
  tags: 'tags',
  reviewed: 'reviewed',
}

/** Field names in words, joined: "category, tags and notes". */
export function fieldsText(fields: string[]): string {
  const words = fields.map((f) => FIELD_WORDS[f] ?? f)
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

/**
 * The draft for a rule made from a transaction's edits: its merchant text as the condition and
 * each field the user edited, with the transaction's value, switched on.
 */
export function draftFromTransaction(t: Transaction): RuleDraft {
  const draft = emptyDraft()
  const edited = new Set(editedFields(t))
  draft.name = t.merchant
  draft.conditions = [{ ...newCondition('merchant'), value: t.original_merchant }]
  const f = draft.fields
  if (edited.has('category') && t.category) f.category = { on: true, value: t.category }
  if (edited.has('merchant') && t.merchant !== t.original_merchant) f.merchant = { on: true, value: t.merchant }
  if (edited.has('tags') && t.tags.length > 0) f.tags = { on: true, value: [...t.tags] }
  if (edited.has('transaction_type') && t.transaction_type) f.transaction_type = { on: true, value: t.transaction_type }
  if (edited.has('notes') && t.notes) f.notes = { on: true, value: t.notes }
  return draft
}

/** The sentence for what a rule did to a transaction: "Set by rule “Coffee”: category, tags." */
export function appliedParts(rule: AppliedRule): { prefix: string; suffix: string } {
  if (rule.fields.includes('split')) return { prefix: 'Split by rule ', suffix: '.' }
  return { prefix: 'Set by rule ', suffix: `: ${fieldsText(rule.fields)}.` }
}

// ---- validation and conversion ----

const DECIMAL = /^\d+(\.\d+)?$/
const isDecimal = (text: string) => DECIMAL.test(text.trim())

function conditionProblem(c: ConditionDraft): string | null {
  if (c.field === 'type') return null
  if (c.field !== 'amount') return c.value.trim() === '' ? `Enter a ${c.field} to match.` : null
  const bad = 'Amounts must be numbers of zero or more.'
  if (c.operator !== 'between') return isDecimal(c.value) ? null : bad
  if (!isDecimal(c.value) || !isDecimal(c.max)) return bad
  return Number(c.value) > Number(c.max) ? 'The smallest amount must not be above the largest.' : null
}

function toCondition(c: ConditionDraft): Condition {
  const value = c.value.trim()
  switch (c.field) {
    case 'merchant':
      return { field: 'merchant', operator: c.operator as 'contains' | 'equals', value }
    case 'account':
      return { field: 'account', operator: 'is', value }
    case 'type':
      return { field: 'type', operator: 'is', value: c.value as 'Income' | 'Expense' }
    default:
      return c.operator === 'between'
        ? { field: 'amount', operator: 'between', min: value, max: c.max.trim() }
        : {
            field: 'amount',
            operator: c.operator as 'equals' | 'at_least' | 'at_most',
            value,
          }
  }
}

const hundredths = (percent: string) => Math.round(Number(percent) * 100)

/** The percents of the parts before a remainder (or all of them), in hundredths of a percent. */
export const partsTotal = (parts: PartDraft[]) =>
  parts.filter((p) => !p.remainder).reduce((sum, p) => sum + (isDecimal(p.percent) ? hundredths(p.percent) : 0), 0) /
  100

function splitProblem(parts: PartDraft[]): string | null {
  for (const part of parts.filter((p) => !p.remainder)) {
    if (!isDecimal(part.percent) || Number(part.percent) <= 0 || Number(part.percent) > 100)
      return 'Each percent must be above 0 and at most 100.'
  }
  const total = partsTotal(parts)
  if (parts.some((p) => p.remainder)) {
    return total < 100 ? null : 'The percents before the remainder must total less than 100.'
  }
  return Math.round(total * 100) === 10000 ? null : 'The percents must total 100.'
}

function fieldsProblem(f: FieldsDraft): string | null {
  if (!Object.values(f).some((x) => x.on)) return 'Choose at least one thing for the rule to do.'
  if (f.category.on && f.category.value === '') return 'Choose a category.'
  if (f.merchant.on && f.merchant.value.trim() === '') return 'Enter a merchant name.'
  if (f.tags.on && f.tags.value.length === 0) return 'Add at least one tag.'
  if (f.notes.on && f.notes.value.trim() === '') return 'Enter the notes to set.'
  return null
}

/** The first reason the draft cannot be saved, or null. */
export function problemOf(draft: RuleDraft): string | null {
  if (draft.name.trim() === '') return 'Enter a name.'
  for (const c of draft.conditions) {
    const problem = conditionProblem(c)
    if (problem) return problem
  }
  return draft.mode === 'split' ? splitProblem(draft.parts) : fieldsProblem(draft.fields)
}

function toActions(draft: RuleDraft): Actions {
  if (draft.mode === 'split') {
    return {
      split: draft.parts.map((p): SplitPart => {
        const category = p.category === '' ? null : p.category
        return p.remainder
          ? { remainder: true, category }
          : { percent: p.percent.trim(), category }
      }),
    }
  }
  const f = draft.fields
  const fields: FieldActions = {}
  if (f.category.on) fields.category = f.category.value
  if (f.merchant.on) fields.merchant = f.merchant.value.trim()
  if (f.tags.on) fields.tags = f.tags.value
  if (f.transaction_type.on) fields.transaction_type = f.transaction_type.value
  if (f.reviewed.on) fields.reviewed = true
  if (f.notes.on) fields.notes = f.notes.value.trim()
  return { fields }
}

/** The conditions and actions to send, or null while the draft is not valid. */
export function toPayload(draft: RuleDraft): RulePayload | null {
  if (problemOf(draft) !== null) return null
  return { conditions: draft.conditions.map(toCondition), actions: toActions(draft) }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** What differs between the rule as saved and the (valid) draft, to send in a PATCH. */
export function patchFor(rule: Rule, draft: RuleDraft): RulePatch {
  const payload = toPayload(draft)
  const patch: RulePatch = {}
  if (draft.name.trim() !== rule.name) patch.name = draft.name.trim()
  if (payload && !same(payload.conditions, rule.conditions)) patch.conditions = payload.conditions
  if (payload && !same(payload.actions, rule.actions)) patch.actions = payload.actions
  return patch
}

// ---- text ----

export const matchLabel = (count: number) => `${count} ${count === 1 ? 'match' : 'matches'}`

const AMOUNT_WORDS: Record<string, string> = {
  equals: 'equals',
  at_least: 'is at least',
  at_most: 'is at most',
}

function describeCondition(c: Condition): string {
  switch (c.field) {
    case 'merchant':
      return `Merchant ${c.operator} “${c.value}”`
    case 'amount':
      return c.operator === 'between'
        ? `Amount between ${c.min} and ${c.max}`
        : `Amount ${AMOUNT_WORDS[c.operator]} ${c.value}`
    case 'account':
      return `Account is ${c.value}`
    default:
      return `Type is ${c.value}`
  }
}

function describeActions(actions: Actions): string {
  if ('split' in actions) {
    const parts = actions.split.map((p) => {
      const share = 'percent' in p ? `${p.percent}%` : 'remainder'
      return p.category ? `${share} ${p.category}` : share
    })
    return `split ${parts.join(' / ')}`
  }
  const f = actions.fields
  const out: string[] = []
  if (f.category !== undefined) out.push(`category ${f.category}`)
  if (f.merchant !== undefined) out.push(`merchant ${f.merchant}`)
  if (f.tags !== undefined) out.push(`${f.tags.length === 1 ? 'tag' : 'tags'} ${f.tags.join(', ')}`)
  if (f.transaction_type !== undefined) out.push(`type ${f.transaction_type}`)
  if (f.reviewed !== undefined) out.push('mark reviewed')
  if (f.notes !== undefined) out.push('set notes')
  return out.length > 0 ? out.join(', ') : 'nothing'
}

/** A one-line description of a rule: its conditions, an arrow, then what it does. */
export function summary(rule: { conditions: Condition[]; actions: Actions }): string {
  return `${rule.conditions.map(describeCondition).join(' and ')} → ${describeActions(rule.actions)}`
}

/** What a save did, for a status message. */
export function resultMessage(name: string, verb: 'Saved' | 'Created', result: RuleResult): string {
  const n = result.changed
  const changed = `${n} ${n === 1 ? 'transaction' : 'transactions'} changed`
  const skipped = result.skipped > 0 ? `, ${result.skipped} skipped because they are reviewed or already split` : ''
  return `${verb} ${name}. ${changed}${skipped}.`
}


// ---- preview text ----

/** One sentence that accounts for every matching transaction, e.g. "8 transactions match: 7 would change, 1 already has these values". */
export function previewSummary(p: Pick<Preview, 'matched' | 'would_change' | 'unchanged' | 'skipped'>): string {
  const parts: string[] = []
  if (p.would_change > 0) parts.push(`${p.would_change} would change`)
  if (p.unchanged > 0) parts.push(`${p.unchanged} already ${p.unchanged === 1 ? 'has' : 'have'} these values`)
  if (p.skipped > 0) {
    parts.push(`${p.skipped} skipped because ${p.skipped === 1 ? 'it is' : 'they are'} reviewed or already split`)
  }
  return `${p.matched} ${p.matched === 1 ? 'transaction matches' : 'transactions match'}: ${parts.join(', ')}`
}

const CHANGE_LABELS: Record<PreviewChange['field'], string> = {
  merchant: 'Merchant',
  category: 'Category',
  transaction_type: 'Type',
  notes: 'Notes',
  tags: 'Tags',
  reviewed: 'Reviewed',
  split: 'Split',
}

const shown = (v: PreviewChange['before'] | PreviewChange['after']): string =>
  v === null || v === '' ? 'none' : String(v)

/** A change as text: "Category: Dining → Coffee", "Tags: + coffee", "Split into 2 parts". */
export function changeLabel(c: PreviewChange): string {
  if (c.field === 'split') return `Split into ${c.after} parts`
  if (c.field === 'reviewed') return c.after ? 'Marked reviewed' : 'Marked not reviewed'
  if (c.field === 'tags') {
    const before = (c.before as string[]) ?? []
    const after = (c.after as string[]) ?? []
    const added = after.filter((t) => !before.includes(t)).map((t) => `+ ${t}`)
    const removed = before.filter((t) => !after.includes(t)).map((t) => `− ${t}`)
    return `Tags: ${[...added, ...removed].join(', ')}`
  }
  return `${CHANGE_LABELS[c.field]}: ${shown(c.before)} → ${shown(c.after)}`
}

/** "−$4.15" for money out, "+$12.00" for money in. */
export function signedAmount(t: Pick<Transaction, 'amount' | 'transaction_type'>): string {
  const value = signedValue(t)
  return `${value < 0 ? '−' : '+'}${formatCents(Math.abs(value))}`
}

/** "Dec 18" from a "2026-12-18" day, without any time zone shift. */
export function shortDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
