import { describe, expect, it } from 'vitest'
import {
  cashFlowDays,
  compareAt,
  compareRows,
  cumulativeSpend,
  daysInMonth,
  monthWindow,
  niceAxis,
  paceDelta,
  pacePoints,
  paceStatus,
  reviewQueue,
  segments,
  longMonth,
  shortMonth,
  topCategories,
} from './dashboard'
import { tx } from '@/test/fixtures'

const spend = (date: string, amount: string, over: Parameters<typeof tx>[0] = {}) =>
  tx({ transaction_date: date, amount: `-${amount}`, transaction_type: 'Expense', ...over })
const earn = (date: string, amount: string, over: Parameters<typeof tx>[0] = {}) =>
  tx({ transaction_date: date, amount, transaction_type: 'Income', ...over })

describe('monthWindow', () => {
  it('finds the months and today', () => {
    expect(monthWindow('2026-12-21')).toEqual({ month: '2026-12', prevMonth: '2026-11', days: 31, prevDays: 30, day: 21 })
    expect(monthWindow('2026-03-31')).toEqual({ month: '2026-03', prevMonth: '2026-02', days: 31, prevDays: 28, day: 31 })
    expect(monthWindow('2026-01-05')).toMatchObject({ prevMonth: '2025-12', prevDays: 31 })
  })

  it('knows 28, 29, 30 and 31 day months', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
    expect(daysInMonth('2026-04')).toBe(30)
    expect(daysInMonth('2026-12')).toBe(31)
  })
})

describe('cumulativeSpend', () => {
  it('adds up expenses by day and carries the total over days with none', () => {
    const list = [spend('2026-12-01', '100.10'), spend('2026-12-01', '0.20'), spend('2026-12-04', '50')]
    const cum = cumulativeSpend(list, '2026-12', 5)
    expect(cum).toEqual([0, 100.3, 100.3, 100.3, 150.3, 150.3])
  })

  it('ignores income, deleted, other months and days after today', () => {
    const list = [
      earn('2026-12-02', '2850'),
      spend('2026-12-02', '40', { deleted_at: '2026-12-03T00:00:00+00:00' }),
      spend('2026-11-30', '99'),
      spend('2026-12-22', '77'),
      spend('2026-12-03', '10'),
    ]
    expect(cumulativeSpend(list, '2026-12', 21)[21]).toBe(10)
  })

  it('treats an untyped negative amount as an expense', () => {
    const list = [tx({ transaction_date: '2026-12-02', amount: '-12.00', transaction_type: null })]
    expect(cumulativeSpend(list, '2026-12', 3)[3]).toBe(12)
  })
})

describe('pacePoints', () => {
  it('is the expected income times the day over the days in the month', () => {
    const pace = pacePoints(9300, 31)
    expect(pace[0]).toBe(0)
    expect(pace[21]).toBe(6300)
    expect(pace[31]).toBe(9300)
    expect(pacePoints(2800, 28)[14]).toBe(1400)
  })
})

describe('paceStatus', () => {
  it('uses 1 and 1.1 as the boundaries', () => {
    expect(paceStatus(100, 100)).toBe('ok')
    expect(paceStatus(100.01, 100)).toBe('warn')
    expect(paceStatus(110, 100)).toBe('warn')
    expect(paceStatus(110.01, 100)).toBe('over')
    expect(paceStatus(50, 100)).toBe('ok')
  })

  it('says how far over or under pace', () => {
    const f = (n: number) => `$${n}`
    expect(paceDelta(6350, 6300, f)).toBe('$50 over pace')
    expect(paceDelta(5100, 6300, f)).toBe('$1200 under pace')
    expect(paceDelta(6300, 6300, f)).toBe('$0 under pace')
  })
})

describe('segments', () => {
  it('colors each segment by the status of the day it ends on and joins them end to start', () => {
    const pace = [0, 100, 200, 300, 400]
    const cum = [0, 50, 190, 360, 500]
    const segs = segments(cum, pace, 4)
    expect(segs.map((s) => s.status)).toEqual(['ok', 'over', 'over'])
    expect(segs[0]).toMatchObject({ from: { day: 1, spend: 50 }, to: { day: 2, spend: 190 } })
    expect(segs[1].from).toEqual(segs[0].to)
  })

  it('has a warn run between ok and over', () => {
    const segs = segments([0, 90, 205, 400], [0, 100, 200, 300], 3)
    expect(segs.map((s) => s.status)).toEqual(['warn', 'over'])
  })

  it('stops at today and has none for a single day', () => {
    const none = cumulativeSpend([], '2026-12', 21)
    expect(segments(none, pacePoints(9300, 31), 21)).toHaveLength(20)
    expect(segments(none, pacePoints(9300, 31), 1)).toEqual([])
  })
})

describe('month names', () => {
  it('names a month in full and short', () => {
    expect(longMonth('2026-12')).toBe('December')
    expect(shortMonth('2026-11')).toBe('Nov')
  })
})

describe('compare', () => {
  const nov = cumulativeSpend([spend('2026-11-05', '10'), spend('2026-11-30', '90')], '2026-11', 30)

  it('compares with the same day of the previous month', () => {
    expect(compareAt(nov, 21, 30)).toEqual({ day: 21, spend: 10 })
  })

  it('uses the last day of a shorter previous month', () => {
    const feb = cumulativeSpend([spend('2026-02-28', '280')], '2026-02', 28)
    expect(compareAt(feb, 31, 28)).toEqual({ day: 28, spend: 280 })
  })

  it('has a dash (null) for days the previous month lacks and days not reached', () => {
    const cur = cumulativeSpend([spend('2026-12-02', '5')], '2026-12', 21)
    const rows = compareRows(cur, nov, 21, 31, 30)
    expect(rows).toHaveLength(31)
    expect(rows[13]).toEqual({ day: 14, cur: 5, prev: 10 })
    expect(rows[24]).toEqual({ day: 25, cur: null, prev: 10 })
    expect(rows[30]).toEqual({ day: 31, cur: null, prev: null })
  })
})

describe('topCategories', () => {
  const list = [
    spend('2026-12-02', '300', { category: 'Groceries' }),
    spend('2026-12-03', '200', { category: 'Dining' }),
    spend('2026-12-04', '100', { category: 'Dining' }),
    spend('2026-12-05', '50', { category: 'Transport' }),
    spend('2026-12-06', '50', { category: 'Shopping' }),
    spend('2026-12-07', '25', { category: 'Bills' }),
    spend('2026-12-08', '10', { category: 'Gifts' }),
    spend('2026-12-09', '60', { category: null }),
    spend('2026-12-10', '999', { category: 'Groceries', deleted_at: '2026-12-11T00:00:00+00:00' }),
    earn('2026-12-10', '5000', { category: 'Paycheck' }),
    spend('2026-11-30', '400', { category: 'Rent' }),
  ]

  it('takes the five largest, largest first, with ties by name', () => {
    const { rows, total } = topCategories(list, '2026-12', 21, 5)
    expect(rows.map((r) => r.name)).toEqual(['Dining', 'Groceries', 'Uncategorized', 'Shopping', 'Transport'])
    expect(rows[0]).toMatchObject({ name: 'Dining', amount: 300 })
    expect(total).toBe(795)
    expect(rows[1].share).toBeCloseTo(300 / 795)
  })

  it('groups transactions without a category and lets them lead', () => {
    const only = [spend('2026-12-02', '500', { category: null }), spend('2026-12-02', '10', { category: 'Dining' })]
    expect(topCategories(only, '2026-12', 21, 5).rows[0]).toMatchObject({ name: 'Uncategorized', amount: 500 })
  })

  it('shows fewer than five and handles none', () => {
    expect(topCategories([spend('2026-12-02', '5', { category: 'Dining' })], '2026-12', 21, 5).rows).toHaveLength(1)
    expect(topCategories([], '2026-12', 21, 5)).toEqual({ total: 0, rows: [] })
  })

  it('leaves out days after today', () => {
    expect(topCategories([spend('2026-12-25', '5')], '2026-12', 21, 5).rows).toEqual([])
  })
})

describe('reviewQueue', () => {
  it('lists the five most recent unreviewed, newest date then newest id first, with the total', () => {
    const list = [
      tx({ id: 10, transaction_date: '2026-12-01' }),
      tx({ id: 11, transaction_date: '2026-12-20' }),
      tx({ id: 12, transaction_date: '2026-12-20' }),
      tx({ id: 13, transaction_date: '2026-12-19' }),
      tx({ id: 14, transaction_date: '2026-12-18' }),
      tx({ id: 15, transaction_date: '2026-12-17' }),
      tx({ id: 16, transaction_date: '2026-12-22', reviewed: true }),
      tx({ id: 17, transaction_date: '2026-12-22', deleted_at: '2026-12-23T00:00:00+00:00' }),
    ]
    const { rows, count } = reviewQueue(list, 5)
    expect(rows.map((t) => t.id)).toEqual([12, 11, 13, 14, 15])
    expect(count).toBe(6)
  })

  it('is empty when everything is reviewed', () => {
    expect(reviewQueue([tx({ reviewed: true })], 5)).toEqual({ count: 0, rows: [] })
  })
})

describe('cashFlowDays', () => {
  it('floats each day from the previous running total (the payday example)', () => {
    const list = [
      earn('2026-12-01', '1000'),
      earn('2026-12-17', '2850'),
      spend('2026-12-17', '211'),
      spend('2026-12-18', '90'),
    ]
    const rows = cashFlowDays(list, '2026-12', 18)
    expect(rows).toHaveLength(18)
    expect(rows[16]).toMatchObject({ day: 17, income: 2850, expenses: 211, from: 1000, to: 3639, low: 1000, high: 3639 })
    expect(rows[17]).toMatchObject({ day: 18, expenses: 90, from: 3639, to: 3549, low: 3549, high: 3639 })
    expect(rows[1]).toMatchObject({ day: 2, income: 0, expenses: 0, from: 1000, to: 1000 })
  })

  it('goes negative when expenses lead', () => {
    const rows = cashFlowDays([spend('2026-12-01', '80'), spend('2026-12-02', '20')], '2026-12', 3)
    expect(rows.map((r) => r.to)).toEqual([-80, -100, -100])
    expect(rows[0]).toMatchObject({ from: 0, low: -80, high: 0 })
  })
})

describe('niceAxis', () => {
  it('always includes zero and uses round steps', () => {
    expect(niceAxis(-1150, 1900)).toMatchObject({ min: -2000, max: 2000, step: 1000 })
    const up = niceAxis(0, 3639)
    expect(up.min).toBe(0)
    expect(up.max).toBeGreaterThanOrEqual(3639)
    expect(up.ticks[0]).toBe(0)
    expect(up.ticks.at(-1)).toBe(up.max)
    expect(niceAxis(-50, -10).max).toBe(0)
  })

  it('copes with nothing to plot', () => {
    const axis = niceAxis(0, 0)
    expect(axis.min).toBe(0)
    expect(axis.max).toBeGreaterThan(0)
  })
})

describe('refunds', () => {
  const list = [
    spend('2026-12-01', '120', { category: 'Dining' }),
    spend('2026-12-02', '50', { category: 'Dining', amount: '50' }),
    spend('2026-12-02', '30', { category: 'Groceries' }),
    spend('2026-12-02', '40', { category: 'Shopping', amount: '40' }),
  ]

  it('reduces cumulative spend and raises cash flow', () => {
    expect(cumulativeSpend(list, '2026-12', 2)).toEqual([0, 120, 60])
    expect(cashFlowDays(list, '2026-12', 2)[1]).toMatchObject({ expenses: -60, from: -120, to: -60 })
  })

  it('nets each category, leaving out those without positive spend', () => {
    const { total, rows } = topCategories(list, '2026-12', 2, 5)
    expect(total).toBe(60)
    expect(rows).toEqual([
      { name: 'Dining', amount: 70, share: 0.7 },
      { name: 'Groceries', amount: 30, share: 0.3 },
    ])
  })
})
