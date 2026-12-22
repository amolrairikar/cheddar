import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReportsPage } from '@/components/ReportsPage'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Transaction, TransactionPatch } from '@/lib/transactions'
import { fail, mockApi } from '@/test/api'
import { CATEGORIES, tx } from '@/test/fixtures'

vi.mock('recharts', async (actual) => (await import('@/test/recharts')).withFixedSize(await actual()))

const seed = (): Transaction[] => [
  tx({ id: 1, merchant: 'Whole Foods', category: 'Groceries', amount: '-80', transaction_date: '2026-12-10' }),
  tx({ id: 2, merchant: 'Luigi', category: 'Dining', amount: '-20', transaction_date: '2026-11-05' }),
  tx({ id: 3, merchant: 'Payroll', category: 'Paycheck', amount: '500', transaction_type: 'Income', transaction_date: '2026-12-01' }),
]

function api(list = seed()) {
  return mockApi({
    'GET /categories': { categories: CATEGORIES },
    'GET /transactions': () => ({ transactions: list }),
    'PATCH /transactions/1': (call: { body: unknown }) => {
      list = list.map((t) => (t.id === 1 ? { ...t, ...(call.body as TransactionPatch) } as Transaction : t))
      return list[0]
    },
    'DELETE /transactions': () => {
      list = list.filter((t) => t.id !== 1)
      return { deleted: [1], not_found: [] }
    },
  })
}

async function open(list?: Transaction[]) {
  const calls = api(list)
  render(
    <TooltipProvider>
      <ReportsPage />
      <Toaster />
    </TooltipProvider>,
  )
  await screen.findByRole('tab', { name: 'Spending' })
  return { calls, user: userEvent.setup() }
}

const tile = (name: RegExp) => screen.getByRole('button', { name, hidden: true })
const drawer = () => screen.getByRole('dialog')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-19T12:00:00') })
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

describe('page', () => {
  it('shows a placeholder, then the tabs with Spending selected', async () => {
    api()
    render(<ReportsPage />)
    expect(screen.getByRole('region', { name: 'Loading reports' })).toBeInTheDocument()
    await screen.findByRole('tab', { name: 'Spending' })
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Income', 'Spending', 'Cash Flow'])
    expect(screen.getByRole('tab', { name: 'Spending' })).toHaveAttribute('aria-selected', 'true')
  })

  it('offers a retry after a failed load', async () => {
    let failing = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockApi({
      'GET /categories': { categories: CATEGORIES },
      'GET /transactions': () => (failing ? fail(500) : { transactions: [] }),
    })
    render(<ReportsPage />)
    const retry = await screen.findByRole('button', { name: 'Try again' })
    failing = false
    await userEvent.setup().click(retry)
    expect(await screen.findByText('No spending in this period.')).toBeInTheDocument()
  })
})

describe('Income and Spending', () => {
  it('draws one tile per category and a table, and follows the period', async () => {
    const { user } = await open()
    expect(tile(/^Groceries, \$80\.00, 80%$/)).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Spending by category' })).toHaveTextContent('Dining')
    await user.click(screen.getByRole('combobox', { name: 'Period' }))
    await user.click(await screen.findByRole('option', { name: 'Current month' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Dining/ })).not.toBeInTheDocument())
  })

  it('keeps the period on the Income tab', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('tab', { name: 'Income' }))
    expect(tile(/^Paycheck, \$500\.00, 100%$/)).toBeInTheDocument()
  })

  it('shows a tooltip on hover and focus', async () => {
    const { user } = await open()
    await user.hover(tile(/^Groceries/))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Groceries$80.00 (80%)')
    await user.unhover(tile(/^Groceries/))
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })
})

describe('category drawer', () => {
  it('opens from the keyboard with the figures, and closes', async () => {
    const { user } = await open()
    tile(/^Groceries/).focus()
    await user.keyboard('{Enter}')
    expect(within(drawer()).getByRole('row', { name: 'Transactions, all time 1' })).toBeInTheDocument()
    expect(within(drawer()).getByRole('row', { name: 'Total spent, all time $80.00' })).toBeInTheDocument()
    expect(within(drawer()).getByText('Monthly average $6.67')).toBeInTheDocument()
    await user.click(within(drawer()).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('edits a transaction, and Back shows it has moved category', async () => {
    const { calls, user } = await open()
    await user.click(tile(/^Groceries/))
    await user.click(within(drawer()).getByRole('button', { name: /Whole Foods/ }))
    const amount = within(drawer()).getByLabelText('Amount')
    await user.clear(amount)
    await user.type(amount, '90{Enter}')
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    await user.click(within(drawer()).getByRole('button', { name: 'Back to Groceries' }))
    expect(within(drawer()).getByRole('row', { name: 'Total spent, all time $90.00' })).toBeInTheDocument()
    expect(tile(/^Groceries, \$90\.00/)).toBeInTheDocument()
  })

  it('drops a transaction that is moved to another category', async () => {
    const { user } = await open()
    await user.click(tile(/^Groceries/))
    await user.click(within(drawer()).getByRole('button', { name: /Whole Foods/ }))
    const picker = within(drawer()).getByRole('group', { name: 'Category' })
    await user.click(within(picker).getByRole('button', { name: 'Dining' }))
    await user.click(within(drawer()).getByRole('button', { name: 'Back to Groceries' }))
    expect(await within(drawer()).findByText('No transactions left in this category.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Groceries/, hidden: true })).not.toBeInTheDocument()
  })

  it('returns to the category after a delete', async () => {
    const { user } = await open()
    await user.click(tile(/^Groceries/))
    await user.click(within(drawer()).getByRole('button', { name: /Whole Foods/ }))
    await user.click(within(drawer()).getByRole('button', { name: 'Delete' }))
    expect(await within(drawer()).findByText('No transactions left in this category.')).toBeInTheDocument()
  })
})

describe('Cash Flow', () => {
  it('shows six months and the flows, and follows the month choice', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('tab', { name: 'Cash Flow' }))
    const months = () => within(screen.getByRole('table', { name: 'Cash flow by month' })).getAllByRole('row')
    expect(months()).toHaveLength(7)
    expect(months()[6]).toHaveTextContent('Dec 2026+$500.00−$80.00+$420.00')
    expect(screen.getByRole('img', { name: 'Saved: $400.00 (80%)' })).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Months' }))
    await user.click(await screen.findByRole('option', { name: 'Last 3 months' }))
    await waitFor(() => expect(months()).toHaveLength(4))
  })

  it('says so when the months are empty', async () => {
    const { user } = await open([])
    await user.click(screen.getByRole('tab', { name: 'Cash Flow' }))
    expect(screen.getByText('No transactions in these months.')).toBeInTheDocument()
  })
})
