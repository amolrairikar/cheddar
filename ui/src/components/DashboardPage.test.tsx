import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardPage } from '@/components/DashboardPage'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CATEGORIES, tx } from '@/test/fixtures'
import type { Transaction } from '@/lib/transactions'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

const recurring = (month: string, expectedIn = '9300', today = '2026-12-21') => ({
  month,
  today,
  grace_days: 3,
  occurrences: [],
  summary: { on_time: 0, late: 0, pending: 0, expected_out: '0', expected_in: expectedIn },
})

const seed = (): Transaction[] => [
  tx({ id: 1, merchant: 'Whole Foods Market', category: null, amount: '-84.12', transaction_date: '2026-12-20' }),
  tx({ id: 2, merchant: 'Shell', category: null, amount: '-46.30', transaction_date: '2026-12-19' }),
  tx({ id: 3, merchant: 'Netflix', category: 'Dining', amount: '-15.49', transaction_date: '2026-12-18' }),
  tx({ id: 4, merchant: 'Trader Joes', category: null, amount: '-62.78', transaction_date: '2026-12-17' }),
  tx({ id: 5, merchant: 'Chipotle', category: null, amount: '-14.25', transaction_date: '2026-12-16' }),
  tx({ id: 6, merchant: 'Uber', category: null, amount: '-23.90', transaction_date: '2026-12-15' }),
  tx({ id: 7, merchant: 'Payroll', category: 'Paycheck', amount: '2850', transaction_type: 'Income', reviewed: true, transaction_date: '2026-12-03' }),
]

/** An in-memory API: lists, patches and deletes transactions. */
function mockApi(opts: { fail?: () => boolean; expectedIn?: string; apiToday?: string } = {}) {
  let list = seed()
  const calls: string[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${url.replace(/^.*?(?=\/(recurring|transactions|categories))/, '')}`)
    if (opts.fail?.()) return json({}, 500)
    if (url.includes('/recurring')) {
      const month = new URL(url, 'http://x').searchParams.get('month')!
      return json(recurring(month, opts.expectedIn, opts.apiToday))
    }
    if (url.includes('/categories')) return json({ categories: CATEGORIES })
    const one = url.match(/\/transactions\/(\d+)$/)
    if (one && method === 'PATCH') {
      const id = Number(one[1])
      const patch = JSON.parse(String(init!.body))
      list = list.map((t) => (t.id === id ? { ...t, ...patch } : t))
      return json(list.find((t) => t.id === id))
    }
    if (method === 'DELETE') {
      const { ids } = JSON.parse(String(init!.body)) as { ids: number[] }
      list = list.filter((t) => !ids.includes(t.id))
      return json({ deleted: ids, not_found: [] })
    }
    return json({ transactions: list })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { calls, fetchMock }
}

const renderPage = () =>
  render(
    <TooltipProvider>
      <DashboardPage />
      <Toaster />
    </TooltipProvider>,
  )

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00') })
  window.location.hash = '#dashboard'
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const reviewCard = () => screen.getByRole('region', { name: 'Transactions to review', hidden: true })

describe('loading and layout', () => {
  it('shows placeholders, then the five cards in order with a reserved sixth', async () => {
    mockApi()
    const { container } = renderPage()
    expect(screen.getByLabelText('Loading dashboard')).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Monthly spending' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Monthly spending',
      'This month vs. last month',
      'Transactions to review',
      'Top spending categories',
      'Cash flow',
    ])
    expect(screen.queryByLabelText('Loading dashboard')).not.toBeInTheDocument()
    // The reserved card is empty and hidden from assistive technology.
    const hiddenCards = container.querySelectorAll('[aria-hidden=true].border-dashed')
    expect(hiddenCards).toHaveLength(1)
    expect(hiddenCards[0]).toBeEmptyDOMElement()
  })

  it('lays the placeholders and the cards out in at most two columns', async () => {
    mockApi()
    renderPage()
    const placeholders = screen.getByLabelText('Loading dashboard')
    expect(placeholders).toHaveClass('grid-cols-1', 'xl:grid-cols-2')
    expect(placeholders.className).not.toContain('auto-fit')
    const card = await screen.findByRole('region', { name: 'Monthly spending' })
    const grid = card.parentElement!
    expect(grid).toHaveClass('grid-cols-1', 'xl:grid-cols-2')
    expect(grid.className).not.toContain('auto-fit')
  })

  it('uses the API clock and the month expected income', async () => {
    const { calls } = mockApi({ expectedIn: '8000' })
    renderPage()
    expect(await screen.findByText('spent of $8,000 expected this month')).toBeInTheDocument()
    expect(calls).toContain('GET /recurring?month=2026-12')
  })

  it('asks again for the API month when it is not the browser month', async () => {
    const { calls } = mockApi({ apiToday: '2027-01-02' })
    renderPage()
    await screen.findByRole('region', { name: 'Monthly spending' })
    expect(calls).toContain('GET /recurring?month=2027-01')
  })

  it('shows an error with a retry, then the page', async () => {
    let failing = true
    mockApi({ fail: () => failing })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
    failing = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Monthly spending' })).toBeInTheDocument()
  })
})

describe('transactions to review', () => {
  it('shows the five most recent of six unreviewed and counts them all', async () => {
    mockApi()
    renderPage()
    await screen.findByRole('region', { name: 'Transactions to review' })
    const rows = within(reviewCard()).getAllByRole('button')
    expect(rows.map((r) => r.textContent?.split('Review')[0])).toEqual([
      'Whole Foods Market',
      'Shell',
      'Netflix',
      'Trader Joes',
      'Chipotle',
    ])
    expect(within(reviewCard()).getByText('6 not yet reviewed')).toBeInTheDocument()
  })

  it('opens the edit panel in place and keeps the address', async () => {
    mockApi()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Whole Foods Market/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Mark reviewed' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#dashboard')
  })

  it('closes the panel when marked reviewed, and the next transaction moves up', async () => {
    mockApi()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Whole Foods Market/ }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Mark reviewed' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(reviewCard()).queryByText('Whole Foods Market')).not.toBeInTheDocument()
    expect(within(reviewCard()).getByText('Uber')).toBeInTheDocument()
    expect(within(reviewCard()).getByText('5 not yet reviewed')).toBeInTheDocument()
  })

  it('removes a deleted transaction from the list and the count', async () => {
    mockApi()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Shell/ }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Delete/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(reviewCard()).queryByText('Shell')).not.toBeInTheDocument()
    expect(within(reviewCard()).getByText('5 not yet reviewed')).toBeInTheDocument()
  })

  it('saves a category change and updates the row without removing it', async () => {
    mockApi()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Whole Foods Market/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Groceries' }))
    await waitFor(() =>
      expect(within(reviewCard()).getByRole('button', { name: /Whole Foods Market/, hidden: true })).toHaveTextContent('Groceries'),
    )
    expect(within(reviewCard()).getByText('6 not yet reviewed')).toBeInTheDocument()
  })

  it('updates the spend figures after an amount edit', async () => {
    mockApi()
    renderPage()
    expect((await screen.findAllByText('$247', { selector: 'span' })).length).toBe(2)
    await userEvent.click(screen.getByRole('button', { name: /Shell/ }))
    const dialog = await screen.findByRole('dialog')
    const amount = within(dialog).getByLabelText('Amount')
    await userEvent.clear(amount)
    await userEvent.type(amount, '146.30{Enter}')
    await waitFor(() => expect(screen.getAllByText('$347', { selector: 'span' }).length).toBe(2))
  })

  it('says everything is reviewed when nothing is left', async () => {
    mockApi()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/recurring')) return json(recurring('2026-12'))
        if (url.includes('/categories')) return json({ categories: [] })
        return json({ transactions: seed().map((t) => ({ ...t, reviewed: true })) })
      }),
    )
    renderPage()
    expect(await screen.findByText('Every transaction has been reviewed.')).toBeInTheDocument()
  })
})
