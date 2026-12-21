import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecurringPage } from '@/components/RecurringPage'
import { DEFAULT_RULE, type Occurrence, type RecurringResponse } from '@/lib/recurring'
import { tx } from '@/test/fixtures'

const occ = (over: Partial<Occurrence> = {}): Occurrence => ({
  recurring_transaction_id: 7,
  merchant: 'Allstate Auto',
  amount: '412.00',
  transaction_type: 'Expense',
  account: 'Chase Sapphire',
  category: null,
  expected_date: '2026-12-15',
  status: 'late',
  posted_date: null,
  matched_transaction_id: null,
  matched_amount: null,
  recurrence: { ...DEFAULT_RULE, anchor_date: '2026-11-15' },
  ...over,
})

const response = (month: string, occurrences: Occurrence[], over: Partial<RecurringResponse> = {}): RecurringResponse => ({
  month,
  today: '2026-12-21',
  grace_days: 3,
  occurrences,
  summary: {
    on_time: occurrences.filter((o) => o.status === 'on_time').length,
    late: occurrences.filter((o) => o.status === 'late').length,
    pending: occurrences.filter((o) => o.status === 'pending').length,
    expected_out: '2552.50',
    expected_in: '6400',
  },
  ...over,
})

const DECEMBER = [
  occ(),
  occ({ recurring_transaction_id: 8, merchant: 'Netflix', amount: '15.49', expected_date: '2026-12-05', status: 'on_time', posted_date: '2026-12-05', matched_transaction_id: 80 }),
  occ({ recurring_transaction_id: 9, merchant: 'Payroll', amount: '3200', transaction_type: 'Income', expected_date: '2026-12-25', status: 'pending' }),
  occ({ recurring_transaction_id: 10, merchant: 'Gym', amount: '29', expected_date: '2026-12-18', status: 'late', posted_date: '2026-12-23', matched_transaction_id: 81 }),
  occ({ recurring_transaction_id: 11, merchant: 'Hulu', amount: '9', expected_date: '2026-12-05', status: 'on_time', posted_date: '2026-12-05' }),
]

type Handler = (url: string) => Response | Promise<Response>
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function mockFetch(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => handler(String(input)))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const byMonth = (months: Record<string, Occurrence[]>) => (url: string) => {
  const month = new URL(url).searchParams.get('month')!
  return json(response(month, months[month] ?? []))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const setup = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

describe('loading and display', () => {
  it('shows placeholders, then the current month with cards and today highlighted', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    expect(screen.getByLabelText('Loading recurring transactions')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'December 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Calendar' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('group', { name: 'Calendar for December 2026' })).toBeInTheDocument()
    const today = document.querySelector('[aria-current=date]')!
    expect(today).toHaveTextContent('21')
    expect(screen.getByText('$2,552.50')).toBeInTheDocument()
    expect(screen.getByText('$6,400.00 in')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Recurring', level: 1 })).toBeInTheDocument()
  })

  it('counts on time, late and pending', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    await screen.findByRole('heading', { name: 'December 2026' })
    const card = (label: string) => screen.getAllByText(label, { selector: 'p' })[0].closest('[data-slot=card]')!
    expect(card('On time')).toHaveTextContent('2')
    expect(card('Late')).toHaveTextContent('2')
    expect(card('Pending')).toHaveTextContent('1')
  })

  it('places chips on their day only, several on one day, with full names', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const chip = await screen.findByRole('button', { name: 'Allstate Auto, December 15, 2026, late' })
    expect(chip.closest('[aria-current]')).toBeNull()
    const cell = chip.parentElement!
    expect(cell).toHaveTextContent('15')
    expect(within(cell).getAllByRole('button')).toHaveLength(1)
    const fifth = screen.getByRole('button', { name: 'Netflix, December 5, 2026, on time' }).parentElement!
    expect(within(fifth).getAllByRole('button')).toHaveLength(2)
    expect(within(fifth).getByRole('button', { name: /Hulu/ })).toBeInTheDocument()
  })

  it('dims neighbouring days and starts weeks on Sunday', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const calendar = await screen.findByRole('group', { name: 'Calendar for December 2026' })
    expect(within(calendar).getAllByText(/^(Sun|Mon)$/).map((e) => e.textContent)).toEqual(['Sun', 'Mon'])
    const first = calendar.querySelectorAll('.grid-cols-7')[1].firstElementChild!
    expect(first).toHaveTextContent('29') // Sunday, November 29
    expect(first).toHaveClass('bg-muted/40')
    expect(calendar.querySelectorAll('.grid-cols-7')[1].children[2]).not.toHaveClass('bg-muted/40') // December 1
  })
})

describe('selecting', () => {
  it('selects a chip and shows the occurrence in the detail card', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const user = setup()
    await screen.findByRole('heading', { name: 'December 2026' })
    expect(screen.queryByRole('region', { name: 'Occurrence details' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Select a transaction/)).not.toBeInTheDocument()
    const chip = screen.getByRole('button', { name: 'Allstate Auto, December 15, 2026, late' })
    await user.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    const card = screen.getByRole('region', { name: 'Occurrence details' })
    expect(within(card).getByText('Allstate Auto')).toBeInTheDocument()
    expect(within(card).getByText('Monthly on the 15th')).toBeInTheDocument()
    expect(within(card).getByText('−$412.00')).toBeInTheDocument()
    expect(within(card).getByText('Late · 6 days')).toBeInTheDocument()
    expect(within(card).getByText('Not found')).toBeInTheDocument()
    expect(within(card).queryByRole('link', { name: 'View transaction' })).not.toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Edit recurrence' })).toHaveAttribute('href', '#transactions?open=7')
  })

  it('closes the detail card with the X, and the chip is no longer selected', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const user = setup()
    const chip = await screen.findByRole('button', { name: /Allstate/ })
    await user.click(chip)
    await user.click(screen.getByRole('button', { name: 'Close details' }))
    expect(screen.queryByRole('region', { name: 'Occurrence details' })).not.toBeInTheDocument()
    expect(chip).toHaveAttribute('aria-pressed', 'false')
  })

  it('closes the detail card with Escape', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const user = setup()
    const chip = await screen.findByRole('button', { name: /Allstate/ })
    await user.click(chip)
    expect(screen.getByRole('region', { name: 'Occurrence details' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Occurrence details' })).not.toBeInTheDocument()
    expect(chip).toHaveAttribute('aria-pressed', 'false')
  })

  it('works from the keyboard', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const user = setup()
    const chip = await screen.findByRole('button', { name: /Netflix/ })
    chip.focus()
    await user.keyboard('{Enter}')
    expect(chip).toHaveAttribute('aria-pressed', 'true')
  })

  it('describes matched on time, posted late, and upcoming occurrences', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const user = setup()
    await user.click(await screen.findByRole('button', { name: /Netflix/ }))
    let card = screen.getByRole('region', { name: 'Occurrence details' })
    expect(within(card).getByText('On time')).toBeInTheDocument()
    expect(within(card).getAllByText('Dec 5, 2026')).toHaveLength(2)
    expect(within(card).getByRole('link', { name: 'View transaction' })).toHaveAttribute('href', '#transactions?open=80')

    await user.click(screen.getByRole('button', { name: /Gym/ }))
    card = screen.getByRole('region', { name: 'Occurrence details' })
    expect(within(card).getByText('Late · 5 days')).toBeInTheDocument()
    expect(within(card).getByText('Dec 23, 2026')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Payroll/ }))
    card = screen.getByRole('region', { name: 'Occurrence details' })
    expect(within(card).getByText('Pending · Upcoming')).toBeInTheDocument()
    expect(within(card).getByText('—')).toBeInTheDocument()
    expect(within(card).getByText('+$3,200.00')).toBeInTheDocument()
  })
})

describe('list view', () => {
  it('lists rows by date with amount and status, and selects one', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER }))
    render(<RecurringPage />)
    const user = setup()
    await screen.findByRole('heading', { name: 'December 2026' })
    await user.click(screen.getByRole('button', { name: 'List' }))
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('group', { name: /Calendar for/ })).not.toBeInTheDocument()
    const rows = within(screen.getByRole('list')).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Dec 5'),
      expect.stringContaining('Dec 5'),
      expect.stringContaining('Dec 15'),
      expect.stringContaining('Dec 18'),
      expect.stringContaining('Dec 25'),
    ])
    expect(rows[2]).toHaveTextContent('−$412.00')
    expect(rows[2]).toHaveTextContent('Late · 6 days')
    expect(rows[4]).toHaveTextContent('+$3,200.00')
    await user.click(rows[2])
    expect(rows[2]).toHaveAttribute('aria-pressed', 'true')
    expect(within(screen.getByRole('region', { name: 'Occurrence details' })).getByText('Allstate Auto')).toBeInTheDocument()
    expect(screen.getByText('$2,552.50')).toBeInTheDocument() // cards stay
  })

  it('says so when the month is empty', async () => {
    mockFetch((url) => (url.includes('/transactions') ? json({ transactions: [tx({ recurrence: { ...DEFAULT_RULE, anchor_date: '2026-11-01' } })] }) : byMonth({})(url)))
    render(<RecurringPage />)
    const user = setup()
    await screen.findByRole('group', { name: /Calendar for/ })
    await user.click(screen.getByRole('button', { name: 'List' }))
    expect(screen.getByText('Nothing expected this month.')).toBeInTheDocument()
  })
})

describe('month navigation', () => {
  it('moves forward and back, loads each month and returns to today', async () => {
    const fetchMock = mockFetch(byMonth({ '2026-12': DECEMBER, '2027-01': [occ({ expected_date: '2027-01-15', merchant: 'January Bill' })] }))
    render(<RecurringPage />)
    const user = setup()
    await screen.findByRole('heading', { name: 'December 2026' })
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /January Bill/ })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('/recurring?month=2027-01'), expect.anything())
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(await screen.findByRole('heading', { name: 'December 2026' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument()
  })

  it('shows a past month with the API status', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER, '2026-11': [occ({ merchant: 'Old Bill', status: 'on_time', expected_date: '2026-11-15', posted_date: '2026-11-15' })] }))
    render(<RecurringPage />)
    const user = setup()
    await screen.findByRole('heading', { name: 'December 2026' })
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(await screen.findByRole('button', { name: 'Old Bill, November 15, 2026, on time' })).toBeInTheDocument()
  })

  it('keeps the selection while its month is shown and clears it when the month changes', async () => {
    mockFetch(byMonth({ '2026-12': DECEMBER, '2027-01': [] }))
    render(<RecurringPage />)
    const user = setup()
    await user.click(await screen.findByRole('button', { name: /Allstate/ }))
    await user.click(screen.getByRole('button', { name: 'List' }))
    expect(screen.getAllByRole('button', { name: /Allstate/ })[0]).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await screen.findByRole('heading', { name: 'January 2027' })
    expect(screen.queryByRole('region', { name: 'Occurrence details' })).not.toBeInTheDocument()
  })
})

describe('empty and error states', () => {
  it('shows the empty state when nothing recurs anywhere', async () => {
    mockFetch((url) => (url.includes('/transactions') ? json({ transactions: [tx()] }) : byMonth({})(url)))
    render(<RecurringPage />)
    expect(await screen.findByText('No recurring transactions yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Transactions' })).toHaveAttribute('href', '#transactions')
    expect(screen.queryByRole('group', { name: /Calendar for/ })).not.toBeInTheDocument()
  })

  it('shows an empty month with zero counts when a recurring transaction exists elsewhere', async () => {
    mockFetch((url) =>
      url.includes('/transactions')
        ? json({ transactions: [tx({ recurrence: { ...DEFAULT_RULE, anchor_date: '2026-11-01' } })] })
        : json(response('2026-12', [], { summary: { on_time: 0, late: 0, pending: 0, expected_out: '0', expected_in: '0' } })),
    )
    render(<RecurringPage />)
    expect(await screen.findByRole('group', { name: 'Calendar for December 2026' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Calendar for December 2026' })!.querySelectorAll('button')).toHaveLength(0)
    expect(screen.queryByText('No recurring transactions yet')).not.toBeInTheDocument()
  })

  it('shows the calendar if the transactions check fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch((url) => (url.includes('/transactions') ? json({}, 500) : byMonth({})(url)))
    render(<RecurringPage />)
    expect(await screen.findByRole('group', { name: /Calendar for/ })).toBeInTheDocument()
  })

  it('shows an error with Retry, then loads the month', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let ok = false
    mockFetch((url) => (ok ? byMonth({ '2026-12': DECEMBER })(url) : json({}, 500)))
    render(<RecurringPage />)
    const user = setup()
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
    ok = true
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('group', { name: 'Calendar for December 2026' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the month already shown when the next one fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch((url) => (url.includes('2027-01') ? json({}, 500) : byMonth({ '2026-12': DECEMBER })(url)))
    render(<RecurringPage />)
    const user = setup()
    await screen.findByRole('heading', { name: 'December 2026' })
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Calendar for December 2026' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument())
  })
})
