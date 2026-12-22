import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  allocation,
  amountToCents,
  centsToText,
  signedCents,
  splitEvenly,
  splitTransaction,
  UNCATEGORIZED,
  accountChoices,
  activePreset,
  applyRangeClick,
  categoriesFor,
  type Category,
  createCategory,
  groupOf,
  deleteCategory,
  updateCategory,
  createTransaction,
  datePresets,
  defaultRange,
  deleteTransactions,
  direction,
  fetchCategories,
  fetchTransactions,
  filterTransactions,
  formatSigned,
  fromDateString,
  groupByDay,
  inRange,
  inversePatch,
  isEdited,
  magnitude,
  matchesSearch,
  noFilters,
  pageWindow,
  paginate,
  parseAmount,
  rangeLabel,
  restoreTransactions,
  runBulk,
  signedValue,
  sortTransactions,
  syncMessage,
  storedAmount,
  tabCounts,
  toDateString,
  updateTransaction,
  type Filters,
  type Transaction,
} from './transactions'

let nextId = 1
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: nextId++,
  original_merchant: 'UBER * TRIP',
  original_amount: '-18.23',
  merchant: 'UBER * TRIP',
  amount: '-18.23',
  original_account_name: 'Visa 1234',
  friendly_account_name: null,
  transaction_timestamp: '2026-12-10T15:00:00+00:00',
  transaction_date: '2026-12-10',
  category: null,
  transaction_type: null,
  tags: [],
  notes: null,
  reviewed: false,
  manual: false,
  pinned_fields: [],
  applied_rules: [],
  deleted_at: null,
  split_group_id: null,
  recurrence: null,
  recurring_transaction_id: null,
  ...over,
})

const ALL = noFilters({ from: null, to: null })
const withFilters = (over: Partial<Filters>): Filters => ({ ...ALL, ...over })

afterEach(() => vi.unstubAllGlobals())

describe('request helpers', () => {
  const stub = (ok: boolean, body: unknown, status = ok ? 200 : 500) => {
    const fetchMock = vi.fn().mockResolvedValue({ ok, status, json: async () => body })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('lists transactions', async () => {
    const fetchMock = stub(true, { transactions: [tx()] })
    expect(await fetchTransactions()).toHaveLength(1)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/transactions$/)
  })

  it('lists categories', async () => {
    const dining = { name: 'Dining', color: '#fff', group: 'Expenses', transaction_count: 3 }
    stub(true, { categories: [dining] })
    expect(await fetchCategories()).toEqual([dining])
  })

  it('creates a transaction with a POST body', async () => {
    const fetchMock = stub(true, tx())
    const input = {
      merchant: 'Bakery',
      amount: '-12.50',
      transaction_type: 'Expense' as const,
      transaction_date: '2026-12-19',
      account: 'Visa 1234',
      category: 'Dining',
      tags: [],
      notes: null,
    }
    await createTransaction(input)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/transactions$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual(input)
  })

  it('patches only the fields given, with nulls kept', async () => {
    const fetchMock = stub(true, tx())
    await updateTransaction(7, { merchant: null, reviewed: true })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/transactions\/7$/)
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body)).toEqual({ merchant: null, reviewed: true })
  })

  it('deletes and restores by ids', async () => {
    let fetchMock = stub(true, { deleted: [1, 2], not_found: [] })
    await deleteTransactions([1, 2])
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ ids: [1, 2] })
    fetchMock = stub(true, { restored: [1], not_found: [] })
    await restoreTransactions([1])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/transactions\/restore$/)
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  })

  it('splits a transaction and returns its parts', async () => {
    const parts = [
      { merchant: 'A', amount: '-5.00', transaction_type: 'Expense' as const, transaction_date: '2026-12-18', category: null, tags: [], notes: null },
      { merchant: 'B', amount: '-5.00', transaction_type: 'Expense' as const, transaction_date: '2026-12-18', category: 'Dining', tags: ['x'], notes: null },
    ]
    const fetchMock = stub(true, { transactions: [{ id: 4 }, { id: 9 }] })
    expect(await splitTransaction(4, parts)).toEqual([{ id: 4 }, { id: 9 }])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/transactions\/4\/split$/)
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ parts })
  })

  it('creates a category, with a color only when given', async () => {
    let fetchMock = stub(true, { name: 'Pets', color: null }, 201)
    await createCategory('Pets', 'Expenses')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: 'Pets', group: 'Expenses' })
    fetchMock = stub(true, { name: 'Pets', color: '#123456' }, 201)
    await createCategory('Interest', 'Income', '#123456')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      name: 'Interest',
      group: 'Income',
      color: '#123456',
    })
  })

  it('updates a category by its URL-encoded name, sending only the changes', async () => {
    const fetchMock = stub(true, { name: 'Mortgage/Rent', color: '#112233' })
    await updateCategory('Mortgage/Rent', { color: '#112233' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/categories\/Mortgage%2FRent$/)
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ color: '#112233' })
  })

  it('deletes a category by its URL-encoded name and accepts an empty 204 reply', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      json: () => Promise.reject(new Error('no body')),
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(deleteCategory('Alcohol & Bars')).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/categories\/Alcohol%20%26%20Bars$/)
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
  })

  it('throws on a non-OK response, with the status', async () => {
    stub(false, {}, 409)
    const error = await createCategory('Pets', 'Expenses').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    stub(false, {}, 500)
    await expect(fetchTransactions()).rejects.toThrow('500')
  })
})

describe('direction and amounts', () => {
  it('offers a transaction the categories of its group, and keeps a current one from the other', () => {
    const cats: Category[] = [
      { name: 'Dining', color: null, group: 'Expenses', transaction_count: 0 },
      { name: 'Paycheck', color: null, group: 'Income', transaction_count: 0 },
    ]
    const names = (list: Category[]) => list.map((c) => c.name)
    expect(names(categoriesFor(cats, 'expense', null))).toEqual(['Dining'])
    expect(names(categoriesFor(cats, 'income', null))).toEqual(['Paycheck'])
    expect(names(categoriesFor(cats, 'expense', 'Paycheck'))).toEqual(['Dining', 'Paycheck'])
    expect(names(categoriesFor(cats, 'income', 'Dining'))).toEqual(['Dining', 'Paycheck'])
  })

  it('puts new categories in the group of the direction', () => {
    expect(groupOf('income')).toBe('Income')
    expect(groupOf('expense')).toBe('Expenses')
  })

  it('uses the sign when there is no type', () => {
    expect(direction(tx({ amount: '-18.23' }))).toBe('expense')
    expect(direction(tx({ amount: '18.23' }))).toBe('income')
    expect(direction(tx({ amount: '0.00' }))).toBe('income')
  })

  it('lets the type override the sign', () => {
    expect(direction(tx({ amount: '-18.23', transaction_type: 'Income' }))).toBe('income')
    expect(direction(tx({ amount: '18.23', transaction_type: 'Expense' }))).toBe('expense')
  })

  it('shows the magnitude with a sign from the direction', () => {
    expect(magnitude(tx({ amount: '-18.23' }))).toBe(18.23)
    expect(formatSigned(tx({ amount: '-18.23' }))).toBe('−$18.23')
    expect(formatSigned(tx({ amount: '-18.23', transaction_type: 'Income' }))).toBe('+$18.23')
    expect(formatSigned(tx({ amount: '1200', transaction_type: null }))).toBe('+$1,200.00')
    expect(signedValue(tx({ amount: '-18.23', transaction_type: 'Income' }))).toBe(18.23)
  })

  it('stores expenses negative and income positive', () => {
    expect(storedAmount('20.00', 'expense')).toBe('-20.00')
    expect(storedAmount('20.00', 'income')).toBe('20.00')
    expect(storedAmount('0', 'expense')).toBe('0')
    expect(storedAmount('-5', 'expense')).toBe('-5')
  })

  it('parses typed amounts', () => {
    expect(parseAmount('12.50')).toBe('12.50')
    expect(parseAmount(' $1,200 ')).toBe('1200')
    expect(parseAmount('.5')).toBe('0.5')
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('-3')).toBeNull()
    expect(parseAmount('1.2.3')).toBeNull()
  })
})

describe('search', () => {
  const t = tx({
    merchant: 'Uber Eats',
    original_merchant: 'UBER * EATS PENDING',
    notes: 'Birthday dinner',
    category: 'Dining',
    tags: ['work'],
    friendly_account_name: 'Daily card',
    amount: '-18.23',
  })

  it('matches each searched field, ignoring case', () => {
    for (const q of ['uber eats', 'pending', 'birthday', 'dining', 'daily', 'visa 1234', 'WORK', '18.23', '-18.23']) {
      expect(matchesSearch(t, q), q).toBe(true)
    }
    expect(matchesSearch(t, 'groceries')).toBe(false)
  })

  it('needs every word', () => {
    expect(matchesSearch(t, 'uber dining')).toBe(true)
    expect(matchesSearch(t, 'uber transport')).toBe(false)
    expect(matchesSearch(t, '   ')).toBe(true)
    expect(matchesSearch(t, '')).toBe(true)
  })

  it('finds a note and a tag', () => {
    const a = tx({ notes: 'Birthday dinner' })
    const b = tx({ tags: ['birthday'] })
    const c = tx()
    expect(filterTransactions([a, b, c], withFilters({ search: 'birthday' }))).toEqual([a, b])
  })
})

describe('filterTransactions and tabCounts', () => {
  const dining = tx({ category: 'Dining', tags: ['work'], reviewed: true, transaction_date: '2026-12-01' })
  const transport = tx({ category: 'Transport', friendly_account_name: 'Daily card' })
  const income = tx({ amount: '2000', original_amount: '2000', original_account_name: 'Checking', transaction_date: '2026-11-01' })
  const list = [dining, transport, income]

  it('filters by category and Uncategorized', () => {
    expect(filterTransactions(list, withFilters({ category: 'Transport' }))).toEqual([transport])
    expect(filterTransactions(list, withFilters({ category: UNCATEGORIZED }))).toEqual([income])
  })

  it('filters by the account name as shown', () => {
    expect(filterTransactions(list, withFilters({ account: 'Daily card' }))).toEqual([transport])
    expect(filterTransactions(list, withFilters({ account: 'Visa 1234' }))).toEqual([dining])
    expect(filterTransactions(list, withFilters({ account: 'Checking' }))).toEqual([income])
  })

  it('filters by tag, type and date range', () => {
    expect(filterTransactions(list, withFilters({ tag: 'work' }))).toEqual([dining])
    expect(filterTransactions(list, withFilters({ type: 'income' }))).toEqual([income])
    expect(filterTransactions(list, withFilters({ type: 'expense' }))).toEqual([dining, transport])
    expect(filterTransactions(list, withFilters({ range: { from: '2026-12-01', to: '2026-12-31' } }))).toEqual([dining, transport])
  })

  it('combines filters', () => {
    expect(filterTransactions(list, withFilters({ category: 'Dining', type: 'expense' }))).toEqual([dining])
    expect(filterTransactions(list, withFilters({ category: 'Dining', type: 'income' }))).toEqual([])
  })

  it('narrows by tab', () => {
    expect(filterTransactions(list, ALL, 'review')).toEqual([transport, income])
    expect(filterTransactions(list, ALL, 'reviewed')).toEqual([dining])
    expect(filterTransactions(list, ALL, 'all')).toEqual(list)
  })

  it('counts ignore the tab but follow search and filters', () => {
    expect(tabCounts(list, ALL)).toEqual({ review: 2, reviewed: 1, all: 3 })
    expect(tabCounts(list, withFilters({ type: 'expense' }))).toEqual({ review: 1, reviewed: 1, all: 2 })
  })

  it('counts unreviewed 1, reviewed 2, all 3 after a search', () => {
    const rows = [
      tx({ merchant: 'Lyft a', reviewed: true }),
      tx({ merchant: 'Lyft b', reviewed: true }),
      tx({ merchant: 'Lyft c' }),
      tx({ merchant: 'Other' }),
      tx({ merchant: 'Other 2' }),
    ]
    expect(tabCounts(rows, withFilters({ search: 'lyft' }))).toEqual({ review: 1, reviewed: 2, all: 3 })
  })
})

describe('accounts', () => {
  it('offers original names, labelled with the friendly name when known', () => {
    const choices = accountChoices([
      tx({ original_account_name: 'B' }),
      tx({ original_account_name: 'A', friendly_account_name: 'Alpha' }),
      tx({ original_account_name: 'A', friendly_account_name: 'Alpha' }),
    ])
    expect(choices).toEqual([
      { value: 'A', label: 'Alpha (A)' },
      { value: 'B', label: 'B' },
    ])
  })
})

describe('sortTransactions', () => {
  const a = tx({ merchant: 'banana', amount: '-5', transaction_date: '2026-12-01', transaction_timestamp: '2026-12-01T01:00:00+00:00' })
  const b = tx({ merchant: 'Apple', amount: '-20', transaction_date: '2026-12-03', transaction_timestamp: '2026-12-03T01:00:00+00:00' })
  const c = tx({ merchant: 'cherry', amount: '100', transaction_date: '2026-12-02', transaction_timestamp: '2026-12-02T01:00:00+00:00' })

  it('sorts by date, newest first by default order', () => {
    expect(sortTransactions([a, b, c], { key: 'date', dir: 'desc' })).toEqual([b, c, a])
    expect(sortTransactions([a, b, c], { key: 'date', dir: 'asc' })).toEqual([a, c, b])
  })

  it('sorts by merchant ignoring case', () => {
    expect(sortTransactions([c, a, b], { key: 'merchant', dir: 'asc' })).toEqual([b, a, c])
    expect(sortTransactions([c, a, b], { key: 'merchant', dir: 'desc' })).toEqual([c, a, b])
  })

  it('sorts by signed amount', () => {
    expect(sortTransactions([a, b, c], { key: 'amount', dir: 'asc' })).toEqual([b, a, c])
    expect(sortTransactions([a, b, c], { key: 'amount', dir: 'desc' })).toEqual([c, a, b])
  })

  it('breaks ties newest first, then by id, and does not change the input', () => {
    const x = tx({ amount: '-5', transaction_date: '2026-12-01' })
    const y = tx({ amount: '-5', transaction_date: '2026-12-05', transaction_timestamp: '2026-12-05T00:00:00+00:00' })
    const z = tx({ amount: '-5', transaction_date: '2026-12-05', transaction_timestamp: '2026-12-05T00:00:00+00:00' })
    const input = [x, y, z]
    expect(sortTransactions(input, { key: 'amount', dir: 'asc' })).toEqual([z, y, x])
    expect(input).toEqual([x, y, z])
    expect(sortTransactions([], { key: 'date', dir: 'desc' })).toEqual([])
  })
})

describe('groupByDay', () => {
  it('groups consecutive days and nets in whole cents', () => {
    const rows = [
      tx({ amount: '0.1', transaction_date: '2026-12-02' }),
      tx({ amount: '0.2', transaction_date: '2026-12-02' }),
      tx({ amount: '-18.23', transaction_date: '2026-12-01' }),
      tx({ amount: '-1.10', transaction_date: '2026-12-01', transaction_type: 'Income' }),
    ]
    const groups = groupByDay(rows)
    expect(groups.map((g) => [g.date, g.items.length])).toEqual([['2026-12-02', 2], ['2026-12-01', 2]])
    expect(groups[0].net).toBe(0.3)
    expect(groups[1].net).toBe(-17.13)
  })

  it('is empty for no rows', () => {
    expect(groupByDay([])).toEqual([])
  })
})

describe('paginate', () => {
  it('describes a page', () => {
    expect(paginate(41, 1, 15)).toMatchObject({ page: 1, pageCount: 3, start: 0, end: 15, label: 'Showing 1–15 of 41' })
    expect(paginate(41, 3, 15)).toMatchObject({ start: 30, end: 41, label: 'Showing 31–41 of 41' })
    expect(paginate(41, 1, 25).label).toBe('Showing 1–25 of 41')
  })

  it('clamps a page that no longer exists', () => {
    expect(paginate(30, 3, 15)).toMatchObject({ page: 2, start: 15, end: 30 })
    expect(paginate(30, 0, 15).page).toBe(1)
    expect(paginate(30, Number.NaN, 15).page).toBe(1)
  })

  it('handles an empty list', () => {
    expect(paginate(0, 4, 15)).toEqual({ page: 1, pageCount: 1, start: 0, end: 0, label: '' })
  })

  it('shows every page number up to seven', () => {
    expect(pageWindow(1, 1)).toEqual([1])
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('uses ellipses beyond seven pages', () => {
    expect(pageWindow(1, 10)).toEqual([1, 2, 3, 4, 5, '…', 10])
    expect(pageWindow(4, 10)).toEqual([1, 2, 3, 4, 5, '…', 10])
    expect(pageWindow(5, 10)).toEqual([1, '…', 4, 5, 6, '…', 10])
    expect(pageWindow(7, 10)).toEqual([1, '…', 6, 7, 8, 9, 10])
    expect(pageWindow(10, 10)).toEqual([1, '…', 6, 7, 8, 9, 10])
  })
})

describe('dates', () => {
  it('computes presets from today', () => {
    const p = Object.fromEntries(datePresets('2026-12-19').map((x) => [x.id, x]))
    expect(p['7d']).toMatchObject({ from: '2026-12-13', to: '2026-12-19' })
    expect(p['30d']).toMatchObject({ from: '2026-11-20', to: '2026-12-19' })
    expect(p['month']).toMatchObject({ from: '2026-12-01', to: '2026-12-31' })
    expect(p['last-month']).toMatchObject({ from: '2026-11-01', to: '2026-11-30' })
    expect(p['year']).toMatchObject({ from: '2026-01-01', to: '2026-12-31' })
    expect(p['all']).toMatchObject({ from: null, to: null })
    expect(defaultRange('2026-12-19')).toEqual({ from: '2026-11-20', to: '2026-12-19' })
  })

  it('handles a year boundary and leap days', () => {
    const p = Object.fromEntries(datePresets('2027-01-05').map((x) => [x.id, x]))
    expect(p['last-month']).toMatchObject({ from: '2026-12-01', to: '2026-12-31' })
    expect(p['30d']).toMatchObject({ from: '2026-12-07', to: '2027-01-05' })
    const leap = Object.fromEntries(datePresets('2028-03-10').map((x) => [x.id, x]))
    expect(leap['last-month']).toMatchObject({ from: '2028-02-01', to: '2028-02-29' })
  })

  it('finds the active preset', () => {
    expect(activePreset({ from: '2026-11-20', to: '2026-12-19' }, '2026-12-19')).toBe('30d')
    expect(activePreset({ from: null, to: null }, '2026-12-19')).toBe('all')
    expect(activePreset({ from: '2026-11-05', to: '2026-11-12' }, '2026-12-19')).toBeNull()
  })

  it('includes both ends of a range', () => {
    const r = { from: '2026-11-20', to: '2026-12-19' }
    expect(inRange('2026-11-20', r)).toBe(true)
    expect(inRange('2026-12-19', r)).toBe(true)
    expect(inRange('2026-11-19', r)).toBe(false)
    expect(inRange('2026-12-20', r)).toBe(false)
    expect(inRange('1999-01-01', { from: null, to: null })).toBe(true)
  })

  it('labels a range', () => {
    expect(rangeLabel({ from: '2026-11-20', to: '2026-12-19' })).toBe('Nov 20 – Dec 19, 2026')
    expect(rangeLabel({ from: '2025-12-20', to: '2026-01-05' })).toBe('Dec 20, 2025 – Jan 5, 2026')
    expect(rangeLabel({ from: '2026-11-05', to: '2026-11-05' })).toBe('Nov 5, 2026')
    expect(rangeLabel({ from: null, to: null })).toBe('All time')
  })

  it('picks a range in two clicks, in either order', () => {
    const first = applyRangeClick(null, '2026-11-12')
    expect(first).toEqual({ start: '2026-11-12', range: null })
    expect(applyRangeClick(first.start, '2026-11-05').range).toEqual({ from: '2026-11-05', to: '2026-11-12' })
    expect(applyRangeClick('2026-11-05', '2026-11-12')).toEqual({ start: null, range: { from: '2026-11-05', to: '2026-11-12' } })
    expect(applyRangeClick('2026-11-05', '2026-11-05').range).toEqual({ from: '2026-11-05', to: '2026-11-05' })
  })

  it('converts local days without shifting near midnight', () => {
    const lateNight = new Date(2026, 11, 19, 23, 59)
    const earlyMorning = new Date(2026, 11, 20, 0, 1)
    expect(toDateString(lateNight)).toBe('2026-12-19')
    expect(toDateString(earlyMorning)).toBe('2026-12-20')
    expect(toDateString(fromDateString('2026-12-19'))).toBe('2026-12-19')
  })
})

describe('inversePatch', () => {
  it('reverts unedited merchant, amount and date with null', () => {
    const before = tx()
    expect(inversePatch(before, { merchant: 'Uber', amount: '-20', transaction_date: '2026-12-01' })).toEqual({
      merchant: null,
      amount: null,
      transaction_date: null,
    })
  })

  it('restores the edited values as text', () => {
    const before = tx({ merchant: 'Uber', amount: '-20.00', transaction_date: '2026-12-01' })
    expect(isEdited(before)).toBe(true)
    expect(inversePatch(before, { merchant: 'X', amount: '-1', transaction_date: '2026-12-09' })).toEqual({
      merchant: 'Uber',
      amount: '-20.00',
      transaction_date: '2026-12-01',
    })
  })

  it('restores the other fields', () => {
    const before = tx({ category: 'Dining', transaction_type: 'Expense', tags: ['a'], notes: null, reviewed: true })
    expect(
      inversePatch(before, { category: null, transaction_type: 'Income', tags: [], notes: 'n', reviewed: false }),
    ).toEqual({ category: 'Dining', transaction_type: 'Expense', tags: ['a'], notes: null, reviewed: true })
    expect(inversePatch(tx({ category: null }), { category: 'Dining' })).toEqual({ category: null })
  })

  it('only covers the fields that changed', () => {
    expect(inversePatch(tx(), { reviewed: true })).toEqual({ reviewed: false })
  })

  it('does not call an unedited transaction edited', () => {
    expect(isEdited(tx())).toBe(false)
    expect(isEdited(tx({ amount: '-18.230' }))).toBe(false)
  })
})

describe('runBulk', () => {
  it('reports successes and failures, and caps concurrency', async () => {
    let running = 0
    let peak = 0
    const result = await runBulk([1, 2, 3, 4, 5, 6], async (id) => {
      running++
      peak = Math.max(peak, running)
      await new Promise((r) => setTimeout(r, 1))
      running--
      if (id === 3) throw new Error('boom')
    }, 2)
    expect(result.ok.sort()).toEqual([1, 2, 4, 5, 6])
    expect(result.failed).toEqual([3])
    expect(peak).toBeLessThanOrEqual(2)
  })

  it('handles no ids', async () => {
    expect(await runBulk([], async () => {})).toEqual({ ok: [], failed: [] })
  })
})

describe('syncMessage', () => {
  const tx = (uid: string) => ({ uid, result: { type: 'transaction' } })
  const summary = { uid: 's', result: { type: 'position_summary' } }

  it('counts transactions', () => {
    expect(syncMessage({ parsed_count: 0, failed_count: 0, parsed: [] })).toBe('Synced 0 new transactions')
    expect(syncMessage({ parsed_count: 1, failed_count: 0, parsed: [tx('1')] })).toBe('Synced 1 new transaction')
    expect(syncMessage({ parsed_count: 3, failed_count: 0, parsed: [tx('1'), tx('2'), tx('3')] })).toBe(
      'Synced 3 new transactions',
    )
  })

  it('mentions failed emails', () => {
    expect(syncMessage({ parsed_count: 2, failed_count: 1, parsed: [tx('1'), tx('2')] })).toBe(
      'Synced 2 new transactions; 1 email could not be parsed',
    )
    expect(syncMessage({ parsed_count: 0, failed_count: 2, parsed: [] })).toBe(
      'Synced 0 new transactions; 2 emails could not be parsed',
    )
  })

  it('does not count position summaries', () => {
    expect(syncMessage({ parsed_count: 2, failed_count: 0, parsed: [tx('1'), summary] })).toBe(
      'Synced 1 new transaction',
    )
  })
})

describe('splitting', () => {
  it('shares cents evenly, giving the extra cents to the first part', () => {
    expect(splitEvenly(1000, 3)).toEqual([334, 333, 333])
    expect(splitEvenly(18432, 2)).toEqual([9216, 9216])
    expect(splitEvenly(1, 3)).toEqual([1, 0, 0])
  })

  it('reads and writes cents', () => {
    expect(amountToCents('$1,200.5')).toBe(120050)
    expect(amountToCents('0.07')).toBe(7)
    expect(amountToCents('abc')).toBeNull()
    expect(centsToText(334)).toBe('3.34')
    expect(signedCents({ amount: '-184.32' })).toBe(-18432)
  })

  it('compares the parts with the total', () => {
    expect(allocation(-18432, [-12000, -6432])).toEqual({ remainder: 0, state: 'balanced' })
    expect(allocation(-18432, [-10000, -6432])).toEqual({ remainder: -2000, state: 'left' })
    expect(allocation(-18432, [-12000, -7432])).toEqual({ remainder: 1000, state: 'over' })
    expect(allocation(5000, [3000])).toEqual({ remainder: 2000, state: 'left' })
    expect(allocation(5000, [6000])).toEqual({ remainder: -1000, state: 'over' })
  })
})

describe('refunds (a positive expense)', () => {
  const refund = tx({ amount: '50.00', transaction_type: 'Expense' })
  const purchase = tx({ amount: '-120.00', transaction_type: 'Expense' })

  it('counts as money in, keeping its sign', () => {
    expect(formatSigned(refund)).toBe('+$50.00')
    expect(signedValue(refund)).toBe(50)
    expect(formatSigned(purchase)).toBe('−$120.00')
    expect(formatSigned(tx({ amount: '-50.00', transaction_type: 'Income' }))).toBe('+$50.00')
  })

  it('sorts by amount and nets in its day as money in', () => {
    expect(sortTransactions([refund, purchase], { key: 'amount', dir: 'asc' })).toEqual([purchase, refund])
    expect(groupByDay([purchase, refund])[0].net).toBe(-70)
  })

  it('stores a refund positive', () => {
    expect(storedAmount('45.00', 'expense', true)).toBe('45.00')
  })
})
