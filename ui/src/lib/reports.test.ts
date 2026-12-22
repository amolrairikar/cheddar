import { describe, expect, it } from 'vitest'
import {
  FROM_SAVINGS_COLOR,
  NEUTRAL_COLOR,
  cashFlowMonths,
  categoryDetail,
  categoryTotals,
  formatShare,
  inkOn,
  monthAndYear,
  periodStart,
  sankeyData,
  tileLabels,
} from './reports'
import { CATEGORIES, tx } from '@/test/fixtures'

const TODAY = '2026-12-19'
const spend = (amount: string, date: string, over = {}) => tx({ amount, transaction_date: date, ...over })
const pay = (amount: string, date: string, over = {}) =>
  tx({ amount, transaction_date: date, transaction_type: 'Income', category: 'Paycheck', ...over })

describe('periodStart', () => {
  it('gives the first day of each calendar period', () => {
    expect(periodStart(TODAY, 'month')).toBe('2026-12-01')
    expect(periodStart(TODAY, 'quarter')).toBe('2026-10-01')
    expect(periodStart('2026-03-31', 'quarter')).toBe('2026-01-01')
    expect(periodStart(TODAY, 'year')).toBe('2026-01-01')
    expect(periodStart(TODAY, 'all')).toBeNull()
  })
})

describe('categoryTotals', () => {
  const list = [
    spend('-10', '2026-12-01'),
    spend('-30', '2026-11-30', { category: 'Dining' }),
    spend('-5', '2025-06-01', { category: null }),
    spend('-99', '2026-12-20'),
    spend('-99', '2026-12-02', { deleted_at: '2026-12-03' }),
    pay('100', '2026-12-02'),
  ]

  it('takes one direction through today, leaving out deleted and future ones', () => {
    expect(categoryTotals(list, CATEGORIES, 'expense', 'month', TODAY)).toEqual([
      { category: 'Groceries', name: 'Groceries', cents: 1000, color: '#3366cc', share: 1 },
    ])
    expect(categoryTotals(list, CATEGORIES, 'income', 'year', TODAY).map((c) => c.cents)).toEqual([10000])
  })

  it('orders by total and names and colors the uncategorized', () => {
    const rows = categoryTotals(list, CATEGORIES, 'expense', 'all', TODAY)
    expect(rows.map((c) => c.name)).toEqual(['Dining', 'Groceries', 'Uncategorized'])
    expect(rows[2].color).toBe(NEUTRAL_COLOR)
  })

  it('is empty with no transactions', () => {
    expect(categoryTotals([], CATEGORIES, 'expense', 'all', TODAY)).toEqual([])
  })

  it('formats shares', () => {
    expect(formatShare(0.004)).toBe('<1%')
    expect(formatShare(0.404)).toBe('40%')
    expect(formatShare(0)).toBe('0%')
  })
})

describe('categoryDetail', () => {
  it('covers 12 months across a year boundary, with zero months in the average', () => {
    const detail = categoryDetail(
      [spend('-120', '2026-02-10'), spend('-24', '2025-03-05'), spend('-50', '2025-02-28')],
      'Groceries',
      'expense',
      '2026-02-19',
    )
    expect(detail.months).toHaveLength(12)
    expect(detail.months[0]).toEqual({ month: '2025-03', cents: 2400 })
    expect(detail.months[11]).toEqual({ month: '2026-02', cents: 12000 })
    expect(detail.averageMonth).toBe(1200)
    expect(detail).toMatchObject({ count: 3, largest: 12000, total: 19400, averageTransaction: 6467 })
    expect(monthAndYear(detail.months[0].month)).toBe('Mar 2025')
  })

  it('lists the newest 20', () => {
    const list = Array.from({ length: 25 }, (_, i) => spend('-1', `2026-01-${String(i + 1).padStart(2, '0')}`))
    const detail = categoryDetail(list, 'Groceries', 'expense', TODAY)
    expect(detail.recent).toHaveLength(20)
    expect(detail.recent[0].transaction_date).toBe('2026-01-25')
  })

  it('is all zeros for a category with nothing', () => {
    expect(categoryDetail([], null, 'expense', TODAY)).toMatchObject({
      count: 0,
      largest: 0,
      averageTransaction: 0,
      total: 0,
    })
  })
})

describe('cash flow', () => {
  it('totals each of the last months', () => {
    const months = cashFlowMonths([spend('-40', '2026-12-05'), pay('100', '2026-11-05')], TODAY, 3)
    expect(months).toEqual([
      { month: '2026-10', income: 0, expense: 0, net: 0 },
      { month: '2026-11', income: 10000, expense: 0, net: 10000 },
      { month: '2026-12', income: 0, expense: 4000, net: -4000 },
    ])
  })

  it('sends a surplus to Saved', () => {
    const data = sankeyData([pay('100', '2026-12-05'), spend('-70', '2026-12-06')], CATEGORIES, TODAY, 3)!
    expect(data.nodes.map((n) => [n.name, n.role])).toEqual([
      ['Paycheck', 'source'],
      ['Income', 'hub'],
      ['Groceries', 'target'],
      ['Saved', 'target'],
    ])
    expect(data.links.map((l) => [l.source, l.target, l.value])).toEqual([
      [0, 1, 100],
      [1, 2, 70],
      [1, 3, 30],
    ])
  })

  it('feeds a shortfall from savings', () => {
    const data = sankeyData([pay('50', '2026-12-05'), spend('-60', '2026-12-06')], CATEGORIES, TODAY, 3)!
    expect(data.nodes[1]).toMatchObject({ name: 'From savings', cents: 1000, color: FROM_SAVINGS_COLOR })
    expect(data.nodes.some((n) => n.name === 'Saved')).toBe(false)
    expect(data.links[1]).toMatchObject({ source: 1, target: 2, value: 10 })
  })

  it('is null with nothing in the months', () => {
    expect(sankeyData([spend('-60', '2026-01-06')], CATEGORIES, TODAY, 3)).toBeNull()
  })
})

describe('tile labels', () => {
  it('picks the ink that contrasts', () => {
    expect(inkOn('#2f6b2f')).toBe('#ffffff')
    expect(inkOn('#f4b400')).toBe('#000000')
  })

  it('shows only what fits', () => {
    expect(tileLabels(300, 100, 'Groceries', '$1,200')).toEqual({ showName: true, showAmount: true })
    expect(tileLabels(300, 30, 'Groceries', '$1,200')).toEqual({ showName: true, showAmount: false })
    expect(tileLabels(40, 100, 'Groceries', '$1,200')).toEqual({ showName: false, showAmount: false })
  })
})

describe('refunds', () => {
  const list = [
    spend('-100.00', '2026-12-01', { category: 'Dining' }),
    spend('-60.00', '2026-12-02', { category: 'Dining' }),
    spend('40.00', '2026-12-03', { category: 'Dining' }),
    spend('-20.00', '2026-12-04', { category: 'Shopping' }),
    spend('50.00', '2026-12-05', { category: 'Shopping' }),
  ]

  it('nets category totals and drops a net-refunded category', () => {
    expect(categoryTotals(list, CATEGORIES, 'expense', 'month', TODAY)).toMatchObject([
      { name: 'Dining', cents: 12000, share: 1 },
    ])
  })

  it('takes the largest and average from purchases, and the total net of refunds', () => {
    expect(categoryDetail(list, 'Dining', 'expense', TODAY)).toMatchObject({
      count: 3,
      largest: 10000,
      averageTransaction: 8000,
      total: 12000,
    })
  })

  it('nets the months', () => {
    expect(cashFlowMonths(list, TODAY, 1)).toEqual([{ month: '2026-12', income: 0, expense: 9000, net: -9000 }])
  })

  it('feeds "Income" from a net-refunded category and balances the flows', () => {
    const { nodes, links } = sankeyData(list, CATEGORIES, TODAY, 1)!
    const hub = nodes.findIndex((n) => n.role === 'hub')
    const into = links.filter((l) => l.target === hub)
    const out = links.filter((l) => l.source === hub)
    expect(into.map((l) => [l.name, l.value])).toEqual([['Shopping', 30], ['From savings', 90]])
    expect(out.map((l) => [l.name, l.value])).toEqual([['Dining', 120]])
    expect(nodes[hub].cents).toBe(3000)
  })
})
