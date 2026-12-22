import { formatCents } from './format'
import { ruleOf, type Recurrence, type RecurrenceRule } from './recurring'

export interface Transaction {
  id: number
  original_merchant: string
  original_amount: string
  merchant: string
  /** Signed decimal text: parsed expenses are negative. */
  amount: string
  original_account_name: string
  friendly_account_name: string | null
  transaction_timestamp: string
  /** The edited date, otherwise the UTC date of the timestamp (YYYY-MM-DD). */
  transaction_date: string
  category: string | null
  transaction_type: 'Income' | 'Expense' | null
  tags: string[]
  notes: string | null
  reviewed: boolean
  manual: boolean
  deleted_at: string | null
  /** Shared by the transactions of one split; null unless two or more of them are active. */
  split_group_id: string | null
  /** The rule this transaction holds, or null. */
  recurrence: Recurrence | null
  /** The id of the transaction holding the rule this one is part of (its own id when it holds one), or null. */
  recurring_transaction_id: number | null
  /** Fields the user edited by hand and no rule has set since; a rule that sets one overwrites it. */
  pinned_fields: string[]
  /** Rules that set fields on this transaction, in rule order. A rule's `fields` may include 'split'. */
  applied_rules: AppliedRule[]
}

export interface AppliedRule {
  id: number
  name: string
  fields: string[]
}

export type CategoryGroup = 'Income' | 'Expenses'

export interface Category {
  name: string
  color: string | null
  group: CategoryGroup
  /** Active transactions in the category. */
  transaction_count: number
}

export type Direction = 'income' | 'expense'

/** Fields a PATCH can change. A null clears the field, or reverts a merchant, amount or date. */
export interface TransactionPatch {
  merchant?: string | null
  amount?: string | null
  transaction_date?: string | null
  category?: string | null
  transaction_type?: 'Income' | 'Expense' | null
  tags?: string[]
  notes?: string | null
  reviewed?: boolean
  /** A rule sets or replaces the rule, null removes it. */
  recurrence?: RecurrenceRule | null
  /** Only null is accepted: it unlinks the transaction from its recurring transaction. */
  recurring_transaction_id?: null
}

export interface NewTransaction {
  merchant: string
  amount: string
  transaction_type: 'Income' | 'Expense'
  transaction_date: string
  account: string
  category: string | null
  tags: string[]
  notes: string | null
}

const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

/** A request the API answered with a non-OK status. */
export class ApiError extends Error {
  status: number
  constructor(what: string, status: number) {
    super(`${what} request failed (${status})`)
    this.status = status
  }
}

export async function request<T>(
  what: string,
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const { json, ...rest } = init ?? {}
  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    ...(json !== undefined
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) }
      : {}),
  })
  if (!response.ok) throw new ApiError(what, response.status)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export async function fetchTransactions(signal?: AbortSignal): Promise<Transaction[]> {
  const body = await request<{ transactions: Transaction[] }>('transactions', '/transactions', {
    signal,
  })
  return body.transactions
}

/** The active transactions whose merchant matches (the API's merchant filter). */
export async function fetchTransactionsForMerchant(merchant: string, signal?: AbortSignal): Promise<Transaction[]> {
  const body = await request<{ transactions: Transaction[] }>(
    'transactions',
    `/transactions?merchant=${encodeURIComponent(merchant)}`,
    { signal },
  )
  return body.transactions
}

export function createTransaction(input: NewTransaction): Promise<Transaction> {
  return request('create', '/transactions', { method: 'POST', json: input })
}

export function updateTransaction(id: number, patch: TransactionPatch): Promise<Transaction> {
  return request('update', `/transactions/${id}`, { method: 'PATCH', json: patch })
}

/** One transaction of a split; the first updates the existing transaction, the rest are new. */
export interface SplitPartInput {
  merchant: string
  amount: string
  transaction_type: 'Income' | 'Expense'
  transaction_date: string
  category: string | null
  tags: string[]
  notes: string | null
}

export const MAX_SPLIT_PARTS = 20

/** Split a transaction; resolves to its parts in order, the first being the updated original. */
export async function splitTransaction(id: number, parts: SplitPartInput[]): Promise<Transaction[]> {
  const body = await request<{ transactions: Transaction[] }>('split', `/transactions/${id}/split`, {
    method: 'POST',
    json: { parts },
  })
  return body.transactions
}

export function deleteTransactions(ids: number[]): Promise<{ deleted: number[]; not_found: number[] }> {
  return request('delete', '/transactions', { method: 'DELETE', json: { ids } })
}

export function restoreTransactions(
  ids: number[],
): Promise<{ restored: number[]; not_found: number[] }> {
  return request('restore', '/transactions/restore', { method: 'POST', json: { ids } })
}

export async function fetchCategories(signal?: AbortSignal): Promise<Category[]> {
  const body = await request<{ categories: Category[] }>('categories', '/categories', { signal })
  return body.categories
}

export function createCategory(name: string, group: CategoryGroup, color?: string): Promise<Category> {
  return request('create category', '/categories', {
    method: 'POST',
    json: color ? { name, group, color } : { name, group },
  })
}

/** Fields `PATCH /categories/{name}` can change. The group cannot be changed. */
export interface CategoryPatch {
  name?: string
  color?: string | null
}

/** The name is URL-encoded, so one with a slash (such as Mortgage/Rent) reaches the API intact. */
const categoryPath = (name: string) => `/categories/${encodeURIComponent(name)}`

export function updateCategory(name: string, patch: CategoryPatch): Promise<Category> {
  return request('update category', categoryPath(name), { method: 'PATCH', json: patch })
}

/** Remove a category; its transactions become uncategorized. */
export function deleteCategory(name: string): Promise<void> {
  return request('delete category', categoryPath(name), { method: 'DELETE' })
}

/** The part of the `POST /refresh` response the page uses. */
export interface RefreshResult {
  parsed_count: number
  failed_count: number
  parsed: { uid: string; result: { type: string } }[]
}

/** Load pending emails into the database. */
export function syncTransactions(): Promise<RefreshResult> {
  return request('sync', '/refresh', { method: 'POST' })
}

/** The notice after a sync: new transactions (not position summaries) and any emails that failed. */
export function syncMessage(result: RefreshResult): string {
  const n = result.parsed.filter((p) => p.result.type === 'transaction').length
  const failed = result.failed_count
  const base = `Synced ${n} new ${n === 1 ? 'transaction' : 'transactions'}`
  return failed > 0 ? `${base}; ${failed} ${failed === 1 ? 'email' : 'emails'} could not be parsed` : base
}

// ---------------------------------------------------------------- direction and amounts

/** The transaction type when set, otherwise the sign of the amount (negative is an expense). */
export function direction(t: Pick<Transaction, 'amount' | 'transaction_type'>): Direction {
  if (t.transaction_type === 'Income') return 'income'
  if (t.transaction_type === 'Expense') return 'expense'
  return Number(t.amount) < 0 ? 'expense' : 'income'
}

/** The category group a new category for a transaction of this direction belongs in. */
export function groupOf(dir: Direction): CategoryGroup {
  return dir === 'income' ? 'Income' : 'Expenses'
}

/**
 * The categories a transaction of this direction can be given in the picker: those of its group,
 * and also `current` when that is in the other group, so it stays visible and can be cleared.
 */
export function categoriesFor(categories: Category[], dir: Direction, current: string | null): Category[] {
  const group = groupOf(dir)
  return categories.filter((c) => c.group === group || c.name === current)
}

/** The amount without its stored sign. */
export function magnitude(t: Pick<Transaction, 'amount'>): number {
  return Math.abs(Number(t.amount))
}

/** An expense with a positive amount, such as a reimbursement: money in that offsets spending. */
export function isRefund(t: Pick<Transaction, 'amount' | 'transaction_type'>): boolean {
  return direction(t) === 'expense' && Number(t.amount) > 0
}

export function isMoneyIn(t: Pick<Transaction, 'amount' | 'transaction_type'>): boolean {
  return direction(t) === 'income' || isRefund(t)
}

/** Whole cents this adds to its direction's total: negative for a refund. */
export function netCents(t: Pick<Transaction, 'amount' | 'transaction_type'>): number {
  const cents = Math.round(magnitude(t) * 100)
  return isRefund(t) ? -cents : cents
}

/** The amount as a signed number: positive for income and refunds, negative for other expenses. */
export function signedValue(t: Pick<Transaction, 'amount' | 'transaction_type'>): number {
  return isMoneyIn(t) ? magnitude(t) : -magnitude(t)
}

/**
 * Normalise typed amount text ("12.5", "$1,200.00") to plain decimal text, or null when it is
 * not a non-negative number.
 */
export function parseAmount(text: string): string | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,/g, '')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null
  const [whole, fraction = ''] = cleaned.split('.')
  return `${whole || '0'}${fraction ? `.${fraction}` : ''}`
}

/** The amount to store for a typed magnitude: positive for income and refunds, negative for other expenses. */
export function storedAmount(magnitudeText: string, dir: Direction, refund = false): string {
  const digits = magnitudeText.replace(/^[-+]/, '')
  return dir === 'expense' && !refund && Number(digits) !== 0 ? `-${digits}` : digits
}

/** The amount with its sign for display: "+$18.23" or "−$18.23". */
export function formatSigned(t: Pick<Transaction, 'amount' | 'transaction_type'>): string {
  return `${isMoneyIn(t) ? '+' : '−'}${formatCents(magnitude(t))}`
}

/** The amount as editable text, without a sign or thousands separators. */
export function amountInputText(t: Pick<Transaction, 'amount'>): string {
  return Math.abs(Number(t.amount)).toFixed(2)
}

// ---------------------------------------------------------------- accounts and tags

export const accountName = (t: Pick<Transaction, 'friendly_account_name' | 'original_account_name'>) =>
  t.friendly_account_name ?? t.original_account_name

/** Distinct account names as shown (friendly when set), sorted. */
export function accountNames(list: Transaction[]): string[] {
  return [...new Set(list.map(accountName))].sort((a, b) => a.localeCompare(b))
}

/** Distinct original account names, each with the friendly name when known (for the add form). */
export function accountChoices(list: Transaction[]): { value: string; label: string }[] {
  const friendly = new Map<string, string | null>()
  for (const t of list) {
    friendly.set(t.original_account_name, friendly.get(t.original_account_name) ?? t.friendly_account_name)
  }
  return [...friendly]
    .map(([value, name]) => ({ value, label: name ? `${name} (${value})` : value }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

/** Distinct tags, sorted. */
export function allTags(list: Transaction[]): string[] {
  return [...new Set(list.flatMap((t) => t.tags))].sort((a, b) => a.localeCompare(b))
}

// ---------------------------------------------------------------- dates

/** YYYY-MM-DD in local time (never via toISOString, which would shift the day). */
export function toDateString(d: Date): string {
  const y = String(d.getFullYear()).padStart(4, '0')
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Local noon of a YYYY-MM-DD day, for handing to a calendar. */
export function fromDateString(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

function parts(s: string): [number, number, number] {
  const [y, m, d] = s.split('-').map(Number)
  return [y, m, d]
}

function addDays(s: string, n: number): string {
  const [y, m, d] = parts(s)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

function lastDayOfMonth(y: number, m: number): string {
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Inclusive date range; null ends are open, and both null is All time. */
export interface DateRange {
  from: string | null
  to: string | null
}

export interface DatePreset extends DateRange {
  id: string
  label: string
}

export function datePresets(today: string): DatePreset[] {
  const [y, m] = parts(today)
  const first = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`
  const prevY = m === 1 ? y - 1 : y
  const prevM = m === 1 ? 12 : m - 1
  return [
    { id: '7d', label: 'Last 7 days', from: addDays(today, -6), to: today },
    { id: '30d', label: 'Last 30 days', from: addDays(today, -29), to: today },
    { id: 'month', label: 'This month', from: first, to: lastDayOfMonth(y, m) },
    {
      id: 'last-month',
      label: 'Last month',
      from: `${String(prevY).padStart(4, '0')}-${String(prevM).padStart(2, '0')}-01`,
      to: lastDayOfMonth(prevY, prevM),
    },
    { id: 'year', label: 'This year', from: `${String(y).padStart(4, '0')}-01-01`, to: `${String(y).padStart(4, '0')}-12-31` },
    { id: 'all', label: 'All time', from: null, to: null },
  ]
}

export function defaultRange(today: string): DateRange {
  const { from, to } = datePresets(today)[1]
  return { from, to }
}

export const sameRange = (a: DateRange, b: DateRange) => a.from === b.from && a.to === b.to

/** The id of the preset equal to the range, if any. */
export function activePreset(range: DateRange, today: string): string | null {
  return datePresets(today).find((p) => sameRange(p, range))?.id ?? null
}

export function inRange(date: string, range: DateRange): boolean {
  return (range.from === null || date >= range.from) && (range.to === null || date <= range.to)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Nov 5, 2026" */
export function formatDay(s: string, withYear = true): string {
  const [y, m, d] = parts(s)
  return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ''}`
}

/** "Nov 20 – Dec 19, 2026", "Nov 5, 2026" for one day, or "All time". */
export function rangeLabel(range: DateRange): string {
  const { from, to } = range
  if (from === null && to === null) return 'All time'
  if (from === null) return `Until ${formatDay(to!)}`
  if (to === null) return `From ${formatDay(from)}`
  if (from === to) return formatDay(from)
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  return `${formatDay(from, !sameYear)} – ${formatDay(to)}`
}

/**
 * One click of the two-click range pick. With no start chosen the click sets it; the next click
 * completes the range, swapping the ends when it falls before the start.
 */
export function applyRangeClick(
  start: string | null,
  day: string,
): { start: string | null; range: DateRange | null } {
  if (start === null) return { start: day, range: null }
  return day < start
    ? { start: null, range: { from: day, to: start } }
    : { start: null, range: { from: start, to: day } }
}

// ---------------------------------------------------------------- search and filters

export type Tab = 'review' | 'reviewed' | 'all'
export const UNCATEGORIZED = '\u0000uncategorized'

export interface Filters {
  search: string
  /** A category name, UNCATEGORIZED, or null for any. */
  category: string | null
  /** The account name as shown, or null for any. */
  account: string | null
  tag: string | null
  type: Direction | null
  range: DateRange
}

export function noFilters(range: DateRange): Filters {
  return { search: '', category: null, account: null, tag: null, type: null, range }
}

/** Every whitespace-separated word appears, ignoring case, in one of the searched fields. */
export function matchesSearch(t: Transaction, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = [
    t.merchant,
    t.original_merchant,
    t.notes ?? '',
    t.category ?? '',
    t.friendly_account_name ?? '',
    t.original_account_name,
    ...t.tags,
    t.amount,
    amountInputText(t),
  ]
    .join('\n')
    .toLowerCase()
  return words.every((w) => haystack.includes(w))
}

function matchesTab(t: Transaction, tab: Tab): boolean {
  return tab === 'all' || (tab === 'review' ? !t.reviewed : t.reviewed)
}

/** Transactions satisfying the search, every filter and the tab. */
export function filterTransactions(list: Transaction[], f: Filters, tab: Tab = 'all'): Transaction[] {
  return list.filter(
    (t) =>
      matchesTab(t, tab) &&
      inRange(t.transaction_date, f.range) &&
      (f.category === null ||
        (f.category === UNCATEGORIZED ? t.category === null : t.category === f.category)) &&
      (f.account === null || accountName(t) === f.account) &&
      (f.tag === null || t.tags.includes(f.tag)) &&
      (f.type === null || direction(t) === f.type) &&
      matchesSearch(t, f.search),
  )
}

/** Tab counts for the current search and filters; the tabs themselves do not narrow them. */
export function tabCounts(list: Transaction[], f: Filters): Record<Tab, number> {
  const matching = filterTransactions(list, f)
  const review = matching.filter((t) => !t.reviewed).length
  return { review, reviewed: matching.length - review, all: matching.length }
}

// ---------------------------------------------------------------- sorting, grouping, paging

export type SortKey = 'date' | 'merchant' | 'amount'
export interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}
export const DEFAULT_SORT: Sort = { key: 'date', dir: 'desc' }

export function sortTransactions(list: Transaction[], sort: Sort): Transaction[] {
  const sign = sort.dir === 'asc' ? 1 : -1
  const byDate = (a: Transaction, b: Transaction) =>
    a.transaction_date < b.transaction_date
      ? -1
      : a.transaction_date > b.transaction_date
        ? 1
        : a.transaction_timestamp < b.transaction_timestamp
          ? -1
          : a.transaction_timestamp > b.transaction_timestamp
            ? 1
            : 0
  return [...list].sort((a, b) => {
    let c = 0
    if (sort.key === 'merchant') {
      c = a.merchant.localeCompare(b.merchant, undefined, { sensitivity: 'base' })
    } else if (sort.key === 'amount') {
      c = signedValue(a) - signedValue(b)
    } else {
      c = byDate(a, b)
    }
    // Ties fall back to newest first, then by id, whichever way the column is sorted.
    return c * sign || byDate(b, a) || b.id - a.id
  })
}

export interface DayGroup {
  date: string
  items: Transaction[]
  /** Income minus expenses of the group, in dollars. */
  net: number
}

/** Consecutive rows of the same day, with each day's net worked out in whole cents. */
export function groupByDay(list: Transaction[]): DayGroup[] {
  const groups: { date: string; items: Transaction[]; cents: number }[] = []
  for (const t of list) {
    let group = groups[groups.length - 1]
    if (!group || group.date !== t.transaction_date) {
      group = { date: t.transaction_date, items: [], cents: 0 }
      groups.push(group)
    }
    group.items.push(t)
    group.cents += Math.round(signedValue(t) * 100)
  }
  return groups.map(({ date, items, cents }) => ({ date, items, net: cents / 100 }))
}

export const PAGE_SIZES = [10, 15, 25, 50]
export const DEFAULT_PAGE_SIZE = 15

export interface Paging {
  /** The page shown, clamped to 1..pageCount. */
  page: number
  pageCount: number
  /** Slice bounds into the list. */
  start: number
  end: number
  /** "Showing 1–15 of 41", or an empty string when the list is empty. */
  label: string
}

export function paginate(total: number, page: number, pageSize: number): Paging {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), pageCount)
  const start = Math.min((current - 1) * pageSize, total)
  const end = Math.min(start + pageSize, total)
  return {
    page: current,
    pageCount,
    start,
    end,
    label: total === 0 ? '' : `Showing ${start + 1}–${end} of ${total}`,
  }
}

/** Page numbers to show: all of them up to seven, otherwise seven slots with ellipses. */
export function pageWindow(page: number, pageCount: number): (number | '…')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1)
  if (page <= 4) return [1, 2, 3, 4, 5, '…', pageCount]
  if (page >= pageCount - 3) return [1, '…', ...Array.from({ length: 5 }, (_, i) => pageCount - 4 + i)]
  return [1, '…', page - 1, page, page + 1, '…', pageCount]
}

// ---------------------------------------------------------------- undo and review flow

const isoDay = (timestamp: string) => {
  const t = new Date(timestamp)
  return Number.isNaN(t.getTime()) ? timestamp.slice(0, 10) : t.toISOString().slice(0, 10)
}

export const merchantEdited = (t: Transaction) => t.merchant !== t.original_merchant
export const amountEdited = (t: Transaction) => Number(t.amount) !== Number(t.original_amount)
export const dateEdited = (t: Transaction) => t.transaction_date !== isoDay(t.transaction_timestamp)

/** Whether the merchant, amount or date differs from the original. */
export const isEdited = (t: Transaction) => merchantEdited(t) || amountEdited(t) || dateEdited(t)

/** The patch that sets a transaction's merchant, amount and date back to the original. */
export const RESTORE_ORIGINAL: TransactionPatch = { merchant: null, amount: null, transaction_date: null }

/**
 * The patch that undoes `patch` on `before`. A merchant, amount or date that had not been
 * edited is sent as null (revert to the original) so the stored "edited" state comes back exactly.
 */
export function inversePatch(before: Transaction, patch: TransactionPatch): TransactionPatch {
  const inverse: TransactionPatch = {}
  if ('merchant' in patch) inverse.merchant = merchantEdited(before) ? before.merchant : null
  if ('amount' in patch) inverse.amount = amountEdited(before) ? before.amount : null
  if ('transaction_date' in patch) {
    inverse.transaction_date = dateEdited(before) ? before.transaction_date : null
  }
  if ('category' in patch) inverse.category = before.category
  if ('transaction_type' in patch) inverse.transaction_type = before.transaction_type
  if ('tags' in patch) inverse.tags = before.tags
  if ('notes' in patch) inverse.notes = before.notes
  if ('reviewed' in patch) inverse.reviewed = before.reviewed
  if ('recurrence' in patch) inverse.recurrence = before.recurrence ? ruleOf(before.recurrence) : null
  return inverse
}

/**
 * Whether saving `patch` may change which other transactions are linked: a rule or unlink was sent,
 * or a field the rules match on changed for a transaction that is, or could be, recurring.
 */
export function changesRecurrence(patch: TransactionPatch, before: Transaction): boolean {
  if ('recurrence' in patch || 'recurring_transaction_id' in patch) return true
  const matchField = 'merchant' in patch || 'amount' in patch || 'transaction_type' in patch
  return matchField && (before.recurrence !== null || before.recurring_transaction_id !== null)
}

// ---------------------------------------------------------------- splitting

/** Whole cents in typed amount text, or null when it is not a non-negative number. */
export function amountToCents(text: string): number | null {
  const parsed = parseAmount(text)
  return parsed === null ? null : Math.round(Number(parsed) * 100)
}

/** Whole cents as editable amount text, such as 1234 -> "12.34". */
export const centsToText = (cents: number) => (cents / 100).toFixed(2)

/** The amount of a transaction in signed whole cents. */
export const signedCents = (t: Pick<Transaction, 'amount'>) => Math.round(Number(t.amount) * 100)

/** Share `total` cents among `count` parts as evenly as possible; the first gets any extra cents. */
export function splitEvenly(total: number, count: number): number[] {
  const each = Math.floor(total / count)
  const extra = total - each * count
  return Array.from({ length: count }, (_, i) => (i === 0 ? each + extra : each))
}

export interface Allocation {
  /** Signed cents still to assign to reach the transaction's amount (zero when it adds up). */
  remainder: number
  state: 'balanced' | 'left' | 'over'
}

/**
 * How `parts` (signed cents) compare with the transaction's signed `total`: an amount is "left"
 * while the parts fall short of it and "over" once they pass it.
 */
export function allocation(total: number, parts: number[]): Allocation {
  const remainder = total - parts.reduce((sum, p) => sum + p, 0)
  if (remainder === 0) return { remainder, state: 'balanced' }
  return { remainder, state: remainder * Math.sign(total) > 0 ? 'left' : 'over' }
}

/** Run `task` for each id, at most `limit` at a time, and say which succeeded and which failed. */
export async function runBulk(
  ids: number[],
  task: (id: number) => Promise<unknown>,
  limit = 4,
): Promise<{ ok: number[]; failed: number[] }> {
  const ok: number[] = []
  const failed: number[] = []
  let next = 0
  const worker = async () => {
    while (next < ids.length) {
      const id = ids[next++]
      try {
        await task(id)
        ok.push(id)
      } catch {
        failed.push(id)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, ids.length) }, worker))
  return { ok, failed }
}
