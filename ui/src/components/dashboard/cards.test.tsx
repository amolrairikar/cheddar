import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CashFlowCard, CashFlowTip } from '@/components/dashboard/CashFlowCard'
import { CompareTip, MonthComparisonCard } from '@/components/dashboard/MonthComparisonCard'
import { MonthlySpendingCard, SpendTip, type SpendRow } from '@/components/dashboard/MonthlySpendingCard'
import { ReviewCard } from '@/components/dashboard/ReviewCard'
import { TopCategoriesCard } from '@/components/dashboard/TopCategoriesCard'
import { cashFlowDays, cumulativeSpend, monthWindow, topCategories } from '@/lib/dashboard'
import { category, tx } from '@/test/fixtures'

vi.mock('recharts', async (importOriginal) => {
  const { withFixedSize } = await import('@/test/recharts')
  return withFixedSize(await importOriginal<typeof import('recharts')>())
})

const W = monthWindow('2026-12-21')
const spend = (date: string, amount: string, over: Parameters<typeof tx>[0] = {}) =>
  tx({ transaction_date: date, amount: `-${amount}`, transaction_type: 'Expense', ...over })
const earn = (date: string, amount: string, over: Parameters<typeof tx>[0] = {}) =>
  tx({ transaction_date: date, amount, transaction_type: 'Income', ...over })

const lines = (el: HTMLElement) => [...el.querySelector('[role=tooltip]')!.children].map((d) => d.textContent)

describe('MonthlySpendingCard', () => {
  const render21 = (cumulative: number[], expectedIn = 9300) =>
    render(<MonthlySpendingCard window={W} spend={cumulative} expectedIn={expectedIn} />)
  const under = () => cumulativeSpend([spend('2026-12-21', '5100')], '2026-12', 21)
  const near = () => cumulativeSpend([spend('2026-12-01', '6350')], '2026-12', 21)
  const strokes = () => [...document.querySelectorAll('.recharts-line[class*="status-"] path.recharts-line-curve')]

  it('shows the spend against expected income', () => {
    render21(under())
    expect(screen.getByRole('heading', { name: 'Monthly spending' })).toBeInTheDocument()
    expect(screen.getByText('$5,100', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('spent of $9,300 expected this month')).toBeInTheDocument()
    expect(screen.getByText('Expected income $9,300')).toBeInTheDocument()
  })

  it('draws a segment per day, green when under pace', () => {
    render21(under())
    const segs = strokes()
    expect(segs).toHaveLength(20)
    expect(segs.at(-1)).toHaveAttribute('stroke', 'var(--gain)')
    expect(document.querySelectorAll('.status-ok')).toHaveLength(20)
  })

  it('colors segments amber at up to 10% over pace and red beyond', () => {
    // Pace on day 2 is 600; 630 is 5% over and 700 is 17% over.
    const cum = new Array<number>(22).fill(0)
    for (let d = 1; d <= 21; d++) cum[d] = d === 1 ? 300 : d === 2 ? 630 : 700 + d * 400
    render21(cum)
    expect(document.querySelectorAll('.status-warn path.recharts-line-curve')[0]).toHaveAttribute('stroke', 'var(--status-pending-line)')
    expect(document.querySelectorAll('.status-over path.recharts-line-curve').length).toBeGreaterThan(0)
    expect(strokes().at(-1)).toHaveAttribute('stroke', 'var(--loss)')
  })

  it('draws the pace line and marks today', () => {
    render21(near())
    expect(document.querySelector('path[stroke-dasharray="6 5"]')).toBeInTheDocument()
    expect(document.querySelector('.recharts-reference-dot circle')).toHaveAttribute('fill', 'var(--status-pending-line)')
  })

  describe('tooltip', () => {
    const row = (over: Partial<SpendRow>): SpendRow => ({ day: 21, spend: 6350, pace: 6300, status: 'warn', ...over })
    const tip = (r: SpendRow, hasIncome = true) =>
      render(<SpendTip active payload={[{ payload: r }]} month="Dec" hasIncome={hasIncome} />).container

    it('shows the day, spend, pace and how far over', () => {
      const el = tip(row({}))
      expect(screen.getByRole('tooltip')).toBeInTheDocument()
      expect(lines(el)).toEqual(['Dec 21', 'Spent $6,350', 'Pace $6,300', '$50 over pace'])
    })

    it('says under pace in words', () => {
      expect(lines(tip(row({ spend: 5100 })))).toContain('$1,200 under pace')
    })

    it('shows only the pace for a day after today', () => {
      expect(lines(tip(row({ day: 25, spend: null, pace: 7500, status: null })))).toEqual(['Dec 25', 'Pace $7,500'])
    })

    it('omits the pace with no expected income', () => {
      expect(lines(tip(row({ pace: 0 }), false))).toEqual(['Dec 21', 'Spent $6,350'])
    })

    it('renders nothing while inactive', () => {
      render(<SpendTip active={false} payload={[]} month="Dec" hasIncome />)
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    })
  })

  it('omits the pace lines and uses one color with no expected income', () => {
    render21(under(), 0)
    expect(screen.getByText('spent, no income expected this month')).toBeInTheDocument()
    expect(screen.queryByText(/Expected income/)).not.toBeInTheDocument()
    expect(strokes()).toHaveLength(0)
    expect(document.querySelector('path[stroke-dasharray="6 5"]')).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: /No income is expected/ })).toBeInTheDocument()
  })

  it('describes the status for screen readers and lists every day in a table', () => {
    render21(near())
    expect(screen.getByRole('img', { name: /\$6,350 through Dec 21 against \$9,300 of expected income: near pace/ })).toBeInTheDocument()
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows).toHaveLength(32)
    expect(rows[21]).toHaveTextContent('Dec 21$6,350$6,300$50 over pace')
    expect(rows[22]).toHaveTextContent('Dec 22not yet$6,600')
  })

  it('ignores deleted spend', () => {
    const cum = cumulativeSpend([spend('2026-12-02', '40', { deleted_at: '2026-12-03T00:00:00+00:00' })], '2026-12', 21)
    render21(cum)
    expect(screen.getByText('$0', { selector: 'span' })).toBeInTheDocument()
  })
})

describe('MonthComparisonCard', () => {
  const nov = cumulativeSpend([spend('2026-11-05', '100'), spend('2026-11-21', '4982'), spend('2026-11-30', '1968')], '2026-11', 30)
  const dec = cumulativeSpend([spend('2026-12-14', '300'), spend('2026-12-20', '5112')], '2026-12', 21)
  const setup = () => render(<MonthComparisonCard window={W} cur={dec} prev={nov} />)

  it('compares spend so far with last month at the same day', () => {
    setup()
    expect(screen.getByText('$5,412', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('spent vs. $5,082 by Nov 21')).toBeInTheDocument()
    expect(screen.getByText('Nov $7,050')).toBeInTheDocument()
  })

  it('draws both months as lines', () => {
    setup()
    const stroke = (s: string) => document.querySelector(`path.recharts-line-curve[stroke="${s}"]`)
    expect(stroke('var(--chart-5)')).toBeInTheDocument()
    expect(stroke('var(--chart-muted)')).toBeInTheDocument()
  })

  describe('tooltip', () => {
    const show = (row: { day: number; cur: number | null; prev: number | null }) =>
      lines(render(<CompareTip active payload={[{ payload: row }]} cur="Dec" prev="Nov" />).container)

    it('shows both months, each with its day and total', () => {
      expect(show({ day: 14, cur: 300, prev: 100 })).toEqual(['Dec 14: $300', 'Nov 14: $100'])
    })

    it('shows a dash for a day a month lacks or has not reached', () => {
      expect(show({ day: 31, cur: null, prev: null })).toEqual(['Dec 31: —', 'Nov 31: —'])
      expect(show({ day: 25, cur: null, prev: 5082 })).toEqual(['Dec 25: —', 'Nov 25: $5,082'])
    })
  })

  it('compares with the last day of a shorter last month', () => {
    const march = monthWindow('2026-03-31')
    const feb = cumulativeSpend([spend('2026-02-10', '280')], '2026-02', 28)
    render(<MonthComparisonCard window={march} cur={cumulativeSpend([], '2026-03', 31)} prev={feb} />)
    expect(screen.getByText('spent vs. $280 by Feb 28')).toBeInTheDocument()
  })

  it('has a table of both months', () => {
    setup()
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows).toHaveLength(32)
    expect(rows[14]).toHaveTextContent('14$300$100')
  })
})

describe('ReviewCard', () => {
  const rows = [
    tx({ id: 5, merchant: 'Whole Foods Market', category: null, amount: '-84.12', transaction_date: '2026-12-20' }),
    tx({ id: 6, merchant: 'Venmo', transaction_type: 'Income', amount: '45.00', category: 'Paycheck', transaction_date: '2026-12-19' }),
  ]

  it('lists the transactions with the count and the View all link', () => {
    render(<ReviewCard rows={rows} count={12} onOpen={() => {}} />)
    expect(screen.getByText('12 not yet reviewed')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /View all/ })).toHaveAttribute('href', '#transactions?tab=review')
    const first = screen.getByRole('button', { name: /Whole Foods Market/ })
    expect(first).toHaveTextContent('Review')
    expect(first).toHaveTextContent('Dec 20 · Chase Sapphire · Uncategorized')
    expect(first).toHaveTextContent('−$84.12')
    expect(screen.getByRole('button', { name: /Venmo/ })).toHaveTextContent('+$45.00')
  })

  it('opens a transaction when its row is activated', async () => {
    const onOpen = vi.fn()
    render(<ReviewCard rows={rows} count={2} onOpen={onOpen} />)
    await userEvent.click(screen.getByRole('button', { name: /Venmo/ }))
    expect(onOpen).toHaveBeenCalledWith(6)
  })

  it('says everything is reviewed and still links to the list', () => {
    render(<ReviewCard rows={[]} count={0} onOpen={() => {}} />)
    expect(screen.getByText('Every transaction has been reviewed.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /View all/ })).toBeInTheDocument()
  })
})

describe('TopCategoriesCard', () => {
  const list = [
    spend('2026-12-02', '300', { category: 'Groceries' }),
    spend('2026-12-03', '200', { category: 'Dining' }),
    spend('2026-12-04', '100', { category: null }),
    spend('2026-12-05', '50', { category: 'Transport' }),
    spend('2026-12-06', '40', { category: 'Shopping' }),
    spend('2026-12-07', '30', { category: 'Bills' }),
    spend('2026-12-08', '10', { category: 'Gifts' }),
  ]
  const cats = [category('Groceries', 'Expenses', { color: '#4f9a5a' }), category('Dining', 'Expenses', { color: '#c77700' })]
  const top = topCategories(list, '2026-12', 21, 5)

  it('shows the five largest in order with their amounts', () => {
    render(<TopCategoriesCard rows={top.rows} month="2026-12" categories={cats} />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items.map((i) => i.textContent)).toEqual([
      'Groceries$300',
      'Dining$200',
      'Uncategorized$100',
      'Transport$50',
      'Shopping$40',
    ])
  })

  it('sizes bars from the largest and uses the category color', () => {
    render(<TopCategoriesCard rows={top.rows} month="2026-12" categories={cats} />)
    const bars = screen.getAllByTestId('bar')
    expect(bars[0]).toHaveStyle({ width: '92%', background: '#4f9a5a' })
    expect(bars[1]).toHaveStyle({ width: `${(200 / 300) * 92}%` })
  })

  it('shows the share in a tooltip and dims the other bars', () => {
    render(<TopCategoriesCard rows={top.rows} month="2026-12" categories={cats} />)
    fireEvent.mouseEnter(screen.getByText('Dining').closest('li')!)
    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent('Dining: $200')
    expect(tip).toHaveTextContent('27% of December spend')
    expect(screen.getAllByTestId('bar')[0]).toHaveStyle({ opacity: '0.5' })
    fireEvent.mouseLeave(screen.getByText('Dining').closest('li')!)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('says there is no spending yet', () => {
    render(<TopCategoriesCard rows={[]} month="2026-12" categories={[]} />)
    expect(screen.getByText('No spending yet this month')).toBeInTheDocument()
    expect(screen.queryByTestId('bar')).not.toBeInTheDocument()
  })
})

describe('CashFlowCard', () => {
  const list = [
    earn('2026-12-01', '1000'),
    earn('2026-12-17', '2850'),
    spend('2026-12-17', '211'),
    spend('2026-12-18', '90'),
  ]
  const days = cashFlowDays(list, '2026-12', 21)
  const setup = (d = days) => render(<CashFlowCard days={d} month="2026-12" />)
  const fills = () => [...document.querySelectorAll('.recharts-bar-rectangle path')].map((p) => p.getAttribute('fill'))

  it('draws floating bars and no total bar', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Cash flow' })).toBeInTheDocument()
    expect(fills().length).toBeGreaterThan(0)
    expect(screen.queryByText('Net')).not.toBeInTheDocument()
  })

  it('colors income days green and expense days red', () => {
    setup()
    expect(fills()).toContain('var(--gain)')
    expect(fills()).toContain('var(--loss)')
  })

  it('draws a connector between each pair of days', () => {
    setup()
    expect(document.querySelectorAll('.connector')).toHaveLength(20)
  })

  describe('tooltip', () => {
    const show = (day: number, d = days) =>
      lines(render(<CashFlowTip active payload={[{ payload: { ...d[day - 1], range: [0, 0], up: true } }]} month="Dec" />).container)

    it('shows a payday', () => {
      expect(show(17)).toEqual(['Dec 17', 'Income +$2,850', 'Expenses -$211', 'Cumulative +$3,639'])
    })

    it('shows a negative running total', () => {
      const d = cashFlowDays([spend('2026-12-01', '80'), spend('2026-12-02', '20')], '2026-12', 3)
      expect(show(2, d)).toEqual(['Dec 2', 'Income $0', 'Expenses -$20', 'Cumulative -$100'])
    })
  })

  it('lists direction as text in a table', () => {
    setup()
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows[17]).toHaveTextContent('Dec 17$2,850$211Up+$3,639')
    expect(rows[18]).toHaveTextContent('Dec 18$0$90Down+$3,549')
  })
})

describe('refunds', () => {
  it('shows a refund day as money in, on the chart and in the table', () => {
    const days = cashFlowDays([spend('2026-12-01', '50', { amount: '50' })], '2026-12', 1)
    const tip = render(<CashFlowTip active payload={[{ payload: { ...days[0], range: [0, 50], up: true } }]} month="Dec" />)
    expect(lines(tip.container)).toEqual(['Dec 1', 'Income $0', 'Expenses +$50', 'Cumulative +$50'])
    tip.unmount()
    render(<CashFlowCard days={days} month="2026-12" />)
    expect(within(screen.getByRole('table')).getAllByRole('row')[1]).toHaveTextContent('Dec 1$0+$50Up+$50')
  })

  it('shows a refund to review in green', () => {
    render(<ReviewCard count={1} rows={[spend('2026-12-01', '50', { amount: '50' })]} onOpen={vi.fn()} />)
    expect(screen.getByText('+$50.00')).toHaveClass('text-gain')
  })

  it('extends the spending axis below zero', () => {
    render(<MonthlySpendingCard window={W} spend={[0, -200, ...Array(20).fill(-200)]} expectedIn={0} />)
    const ticks = [...document.querySelectorAll('.recharts-yAxis-tick-labels text, .recharts-yAxis text')]
    expect(ticks.map((t) => t.textContent)).toContain('-$200')
  })
})
