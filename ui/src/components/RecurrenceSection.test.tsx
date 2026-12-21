import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RecurrenceSection } from '@/components/RecurrenceSection'
import { DEFAULT_RULE, ruleOf, type Recurrence, type RecurrenceRule } from '@/lib/recurring'
import type { Transaction, TransactionPatch } from '@/lib/transactions'
import { tx } from '@/test/fixtures'

const stored = (rule: Partial<RecurrenceRule> = {}, anchor = '2026-12-14'): Recurrence => ({
  ...DEFAULT_RULE,
  ...rule,
  anchor_date: anchor,
})

const netflix = (over: Partial<Transaction> = {}) =>
  tx({ id: 10, merchant: 'Netflix', amount: '-15.49', transaction_date: '2026-12-14', ...over })

/** Applies each patch to its own copy of the transaction, like the page does with the server's reply. */
function renderSection(initial: Transaction, past: Transaction[] = [], unlink?: (id: number) => Promise<Transaction | null>) {
  const patches: [TransactionPatch, (string | null | undefined)?][] = []
  const onPatch = vi.fn(async (patch: TransactionPatch, message?: string | null) => {
    patches.push([patch, message])
    return true
  })
  const loadPast = vi.fn(async () => past)
  const onUnlinkOther = vi.fn(unlink ?? (async (id: number) => ({ ...past.find((p) => p.id === id)!, recurring_transaction_id: null })))
  function Harness() {
    const [t, setT] = useState(initial)
    return (
      <RecurrenceSection
        transaction={t}
        pending={false}
        loadPast={loadPast}
        onUnlinkOther={onUnlinkOther}
        onPatch={async (patch, message) => {
          const ok = await (message === undefined ? onPatch(patch) : onPatch(patch, message))
          if (ok && 'recurrence' in patch) {
            setT((cur) => ({
              ...cur,
              recurrence: patch.recurrence ? { ...patch.recurrence, anchor_date: cur.transaction_date } : null,
              recurring_transaction_id: patch.recurrence ? cur.id : null,
            }))
          }
          return ok
        }}
      />
    )
  }
  render(<Harness />)
  return { user: userEvent.setup(), onPatch, loadPast, onUnlinkOther, patches }
}

const holder = (rule: Partial<RecurrenceRule> = {}, over: Partial<Transaction> = {}) =>
  netflix({ recurrence: stored(rule), recurring_transaction_id: 10, ...over })

const lastRule = (onPatch: ReturnType<typeof vi.fn>) => {
  const calls = onPatch.mock.calls
  return (calls[calls.length - 1][0] as { recurrence: RecurrenceRule }).recurrence
}

describe('turning recurring on and off', () => {
  it('shows only the switch for a transaction with no rule', () => {
    renderSection(netflix())
    expect(screen.getByRole('switch', { name: 'Recurring' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('Track bills, subscriptions and paychecks')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Repeats' })).not.toBeInTheDocument()
  })

  it('saves a monthly rule with no end and any amount, then shows the controls', async () => {
    const { user, onPatch } = renderSection(netflix())
    await user.click(screen.getByRole('switch', { name: 'Recurring' }))
    expect(onPatch).toHaveBeenCalledWith({ recurrence: DEFAULT_RULE })
    expect(await screen.findByRole('button', { name: 'Monthly' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Monthly on the 14th')).toBeInTheDocument()
    expect(screen.getByText(/Jan 14 · Feb 14 · Mar 14/)).toBeInTheDocument()
  })

  it('clears the rule and says how many transactions were unlinked', async () => {
    const past = [
      holder(),
      netflix({ id: 3, transaction_date: '2026-11-14', recurring_transaction_id: 10 }),
      netflix({ id: 2, transaction_date: '2026-10-14', recurring_transaction_id: 10 }),
    ]
    const { user, onPatch } = renderSection(holder(), past)
    await screen.findByText('Marks 2 past transactions as recurring')
    await user.click(screen.getByRole('switch', { name: 'Recurring' }))
    expect(onPatch).toHaveBeenCalledWith({ recurrence: null }, 'Recurring turned off; 2 transactions unlinked')
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Repeats' })).not.toBeInTheDocument())
  })

  it('has a plain message when nothing was linked', async () => {
    const { user, onPatch } = renderSection(holder(), [holder()])
    await screen.findByText('No past transactions match yet')
    await user.click(screen.getByRole('switch', { name: 'Recurring' }))
    expect(onPatch).toHaveBeenCalledWith({ recurrence: null }, 'Recurring turned off')
  })
})

describe('frequency', () => {
  it('saves a preset and updates the summary', async () => {
    const { user, onPatch } = renderSection(holder())
    await user.click(screen.getByRole('button', { name: 'Quarterly' }))
    expect(lastRule(onPatch)).toMatchObject({ frequency: 'quarterly', interval: null, nth_weekday: null })
    expect(await screen.findByText('Quarterly on the 14th')).toBeInTheDocument()
  })

  it('saves a custom every-N-units rule, defaulting to 3 weeks', async () => {
    const { user, onPatch } = renderSection(holder())
    await user.click(screen.getByRole('button', { name: 'Custom…' }))
    expect(lastRule(onPatch)).toMatchObject({ frequency: 'custom', interval: { every: 3, unit: 'weeks' } })
    expect(await screen.findByText('Every 3 weeks on Mondays')).toBeInTheDocument()
    const every = screen.getByLabelText('Every')
    await user.clear(every)
    await user.type(every, '5')
    await user.tab()
    expect(lastRule(onPatch).interval).toEqual({ every: 5, unit: 'weeks' })
    await user.selectOptions(screen.getByLabelText('Unit'), 'days')
    expect(lastRule(onPatch).interval).toEqual({ every: 5, unit: 'days' })
  })

  it('saves the 4th Thursday of the month', async () => {
    const { user, onPatch } = renderSection(holder())
    await user.click(screen.getByRole('button', { name: 'Custom…' }))
    await user.click(await screen.findByRole('button', { name: 'Day of the month' }))
    expect(lastRule(onPatch)).toMatchObject({ interval: null, nth_weekday: { nth: 4, weekday: 'thursday' } })
    expect(await screen.findByText('Monthly on the 4th Thursday')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Which'), '-1')
    await user.selectOptions(screen.getByLabelText('Weekday'), 'friday')
    expect(lastRule(onPatch).nth_weekday).toEqual({ nth: -1, weekday: 'friday' })
    await user.click(screen.getByRole('button', { name: 'Every N units' }))
    expect(lastRule(onPatch)).toMatchObject({ interval: { every: 3, unit: 'weeks' }, nth_weekday: null })
  })

  it.each(['0', '100', 'x', ''])('does not save %j as N and shows an error', async (value) => {
    const { user, onPatch } = renderSection(holder({ frequency: 'custom', interval: { every: 3, unit: 'weeks' } }))
    const every = screen.getByLabelText('Every')
    await user.clear(every)
    if (value) await user.type(every, value)
    await user.tab()
    expect(onPatch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number from 1 to 99')
  })
})

describe('end', () => {
  it('ends on a date', async () => {
    const { user, onPatch } = renderSection(holder())
    await user.click(screen.getByRole('button', { name: 'On date' }))
    expect(lastRule(onPatch).end.type).toBe('on_date')
    const date = await screen.findByLabelText('End date')
    await user.clear(date)
    await user.type(date, '2027-03-01')
    await user.tab()
    expect(lastRule(onPatch).end).toEqual({ type: 'on_date', date: '2027-03-01' })
    expect(await screen.findByText('Monthly on the 14th until Mar 1, 2027')).toBeInTheDocument()
  })

  it('ends after a count and limits the next occurrences', async () => {
    const { user, onPatch } = renderSection(holder({ frequency: 'weekly' }))
    await user.click(screen.getByRole('button', { name: 'After N' }))
    expect(lastRule(onPatch).end).toEqual({ type: 'after_count', count: 12 })
    const count = await screen.findByLabelText('Number of occurrences')
    await user.clear(count)
    await user.type(count, '3')
    await user.tab()
    expect(lastRule(onPatch).end).toEqual({ type: 'after_count', count: 3 })
    expect(await screen.findByText(/Dec 21 · Dec 28$/)).toBeInTheDocument()
  })

  it('rejects a count of 1 and goes back to never', async () => {
    const { user, onPatch } = renderSection(holder({ end: { type: 'after_count', count: 5 } }))
    const count = screen.getByLabelText('Number of occurrences')
    await user.clear(count)
    await user.type(count, '1')
    await user.tab()
    expect(onPatch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('from 2 to 999')
    await user.click(screen.getByRole('button', { name: 'Never' }))
    expect(lastRule(onPatch).end).toEqual({ type: 'never' })
  })

  it('shows "No more occurrences" when the end leaves none', () => {
    renderSection(holder({ end: { type: 'on_date', date: '2026-12-20' } }))
    expect(screen.getByText(/No more occurrences/)).toBeInTheDocument()
  })

  it('does not save an invalid end date', async () => {
    const { user, onPatch } = renderSection(holder({ end: { type: 'on_date', date: '2027-01-01' } }))
    await user.clear(screen.getByLabelText('End date'))
    await user.tab()
    expect(onPatch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid date')
  })
})

describe('amount', () => {
  it('fills the exact amount from the transaction and can go back to any amount', async () => {
    const { user, onPatch } = renderSection(holder())
    await user.click(screen.getByRole('button', { name: 'Exact amount' }))
    expect(lastRule(onPatch).amount).toBe('15.49')
    expect(await screen.findByLabelText('Exact amount')).toHaveValue('15.49')
    await user.click(screen.getByRole('button', { name: 'Any amount' }))
    expect(lastRule(onPatch).amount).toBeNull()
  })

  it('edits the exact amount and rejects zero', async () => {
    const { user, onPatch } = renderSection(holder({ amount: '15.49' }))
    const field = screen.getByLabelText('Exact amount')
    await user.clear(field)
    await user.type(field, '17.99')
    await user.tab()
    expect(lastRule(onPatch).amount).toBe('17.99')
    onPatch.mockClear()
    await user.clear(field)
    await user.type(field, '0')
    await user.tab()
    expect(onPatch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an amount greater than zero')
  })

  it('does not save an unchanged exact amount', async () => {
    const { user, onPatch } = renderSection(holder({ amount: '15.49' }))
    await user.click(screen.getByLabelText('Exact amount'))
    await user.tab()
    expect(onPatch).not.toHaveBeenCalled()
  })
})

describe('past transactions', () => {
  const past = () => [
    holder({ amount: '15.49' }),
    netflix({ id: 5, transaction_date: '2026-11-14', recurring_transaction_id: 10 }),
    netflix({ id: 4, transaction_date: '2026-10-14', amount: '-9.99' }),
    netflix({ id: 3, transaction_date: '2026-09-14', recurring_transaction_id: null }),
    netflix({ id: 6, merchant: 'netflix', transaction_date: '2026-08-14', amount: '-15.49' }),
    netflix({ id: 7, transaction_date: '2026-07-14', amount: '15.49', transaction_type: 'Income' }),
    tx({ id: 8, merchant: 'Netflix Games', amount: '-1.00' }),
  ]

  it('labels each row and heads the list with the linked count', async () => {
    renderSection(holder({ amount: '15.49' }), past())
    expect(await screen.findByText('Marks 1 past transaction as recurring')).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Dec 14, 2026'),
      expect.stringContaining('Nov 14, 2026'),
      expect.stringContaining('Oct 14, 2026'),
      expect.stringContaining('Sep 14, 2026'),
      expect.stringContaining('Aug 14, 2026'),
    ])
    expect(within(rows[0]).getByText('This transaction')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Recurring')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Different amount')).toBeInTheDocument()
    expect(within(rows[3]).getByText('Unlinked')).toBeInTheDocument()
    expect(within(rows[4]).getByText('Unlinked')).toBeInTheDocument()
  })

  it('offers Unlink only on other recurring rows, and updates the row and count', async () => {
    const { user, onUnlinkOther } = renderSection(holder(), [
      holder(),
      netflix({ id: 5, transaction_date: '2026-11-14', recurring_transaction_id: 10 }),
    ])
    await screen.findByText('Marks 1 past transaction as recurring')
    expect(screen.getAllByRole('button', { name: /^Unlink/ })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Unlink Nov 14, 2026' }))
    expect(onUnlinkOther).toHaveBeenCalledWith(5)
    expect(await screen.findByText('No past transactions match yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Unlink/ })).not.toBeInTheDocument()
    expect(within(screen.getAllByRole('listitem')[1]).getByText('Unlinked')).toBeInTheDocument()
  })

  it('keeps the row when the unlink fails', async () => {
    const { user } = renderSection(
      holder(),
      [holder(), netflix({ id: 5, transaction_date: '2026-11-14', recurring_transaction_id: 10 })],
      async () => null,
    )
    await user.click(await screen.findByRole('button', { name: 'Unlink Nov 14, 2026' }))
    expect(screen.getByText('Marks 1 past transaction as recurring')).toBeInTheDocument()
  })

  it('shows 12 rows and counts the rest', async () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      netflix({ id: 100 + i, transaction_date: `2025-${String((i % 12) + 1).padStart(2, '0')}-14`, recurring_transaction_id: 10 }),
    )
    renderSection(holder(), [holder(), ...many])
    await screen.findByText('Marks 15 past transactions as recurring')
    expect(screen.getAllByRole('listitem')).toHaveLength(12)
    expect(screen.getByText('and 4 more')).toBeInTheDocument()
  })

  it('says so when the list cannot be loaded', async () => {
    const onPatch = vi.fn(async () => true)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <RecurrenceSection
        transaction={holder()}
        pending={false}
        onPatch={onPatch}
        onUnlinkOther={async () => null}
        loadPast={async () => {
          throw new Error('down')
        }}
      />,
    )
    expect(await screen.findByText('Past transactions could not be loaded.')).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})

describe('a member of another recurring transaction', () => {
  it('offers Unlink and a link to the holder, without the switch', async () => {
    const member = netflix({ id: 5, recurring_transaction_id: 10 })
    const { user, onPatch } = renderSection(member)
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.getByText('This transaction is part of a recurring transaction.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View recurring transaction' })).toHaveAttribute('href', '#transactions?open=10')
    await user.click(screen.getByRole('button', { name: 'Unlink' }))
    expect(onPatch).toHaveBeenCalledWith({ recurring_transaction_id: null }, null)
  })

  it('shows the switch again once it is unlinked', () => {
    const { rerender } = render(
      <RecurrenceSection transaction={netflix({ recurring_transaction_id: 10 })} pending={false} onPatch={vi.fn()} onUnlinkOther={vi.fn()} />,
    )
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    rerender(<RecurrenceSection transaction={netflix()} pending={false} onPatch={vi.fn()} onUnlinkOther={vi.fn()} />)
    expect(screen.getByRole('switch', { name: 'Recurring' })).toBeInTheDocument()
  })
})

describe('rule round trip', () => {
  it('sends a stored rule back without its anchor date', () => {
    expect(ruleOf(stored({ amount: '5' }))).toEqual({ ...DEFAULT_RULE, amount: '5' })
  })
})
