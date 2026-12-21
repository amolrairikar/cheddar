import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { TransactionsPage } from '@/components/TransactionsPage'
import { tx } from '@/test/fixtures'

const LIST = [
  tx({ id: 1, merchant: 'Recent unreviewed', reviewed: false, transaction_date: '2026-12-19' }),
  tx({ id: 2, merchant: 'Old unreviewed', reviewed: false, transaction_date: '2026-06-02', transaction_timestamp: '2026-06-02T15:00:00+00:00' }),
  tx({ id: 3, merchant: 'Recent reviewed', reviewed: true, transaction_date: '2026-12-18' }),
]

function mockApi(list = LIST) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      const body = url.includes('/categories') ? { categories: [] } : { transactions: list }
      return new Response(JSON.stringify(body), { status: 200 })
    }),
  )
}

const renderPage = () =>
  render(
    <TooltipProvider>
      <TransactionsPage />
    </TooltipProvider>,
  )

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00') })
  window.matchMedia ??= ((query: string) => ({
    matches: true, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.location.hash = ''
})

const tab = (name: RegExp) => screen.getByRole('tab', { name, hidden: true })

describe('opening on a tab by link', () => {
  it('opens on Needs review across all time for tab=review', async () => {
    window.location.hash = '#transactions?tab=review'
    mockApi()
    renderPage()
    expect(await screen.findByText('Recent unreviewed')).toBeInTheDocument()
    expect(tab(/Needs review/)).toHaveAttribute('aria-selected', 'true')
    expect(tab(/Needs review/)).toHaveTextContent('2')
    // The older unreviewed transaction is outside the usual last 30 days, but is listed.
    expect(screen.getByText('Old unreviewed')).toBeInTheDocument()
    expect(screen.queryByText('Recent reviewed')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /All time/ }).length).toBeGreaterThan(0)
    expect(window.location.hash).toBe('#transactions')
  })

  it('opens on All with the usual range without a tab', async () => {
    window.location.hash = '#transactions'
    mockApi()
    renderPage()
    expect(await screen.findByText('Recent reviewed')).toBeInTheDocument()
    expect(tab(/^All/)).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText('Old unreviewed')).not.toBeInTheDocument()
  })

  it('ignores an unknown tab', async () => {
    window.location.hash = '#transactions?tab=nowhere'
    mockApi()
    renderPage()
    expect(await screen.findByText('Recent reviewed')).toBeInTheDocument()
    expect(tab(/^All/)).toHaveAttribute('aria-selected', 'true')
  })

  it('opens the transaction in open=<id> as well as the Needs review tab', async () => {
    window.location.hash = '#transactions?open=1&tab=review'
    mockApi()
    renderPage()
    expect(await screen.findByRole('button', { name: /Mark reviewed/ })).toBeInTheDocument()
    expect(tab(/Needs review/)).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('#transactions')
  })

  it('shows Inbox zero on the review link when nothing is unreviewed', async () => {
    window.location.hash = '#transactions?tab=review'
    mockApi([LIST[2]])
    renderPage()
    expect(await screen.findByText('Inbox zero')).toBeInTheDocument()
  })
})
