import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TransactionsTable } from '@/components/TransactionsTable'
import { DEFAULT_SORT, type Transaction } from '@/lib/transactions'
import { CATEGORIES, tx } from '@/test/fixtures'

function renderRows(rows: Transaction[]) {
  render(
    <TransactionsTable
      groups={[]}
      rows={rows}
      grouped={false}
      categories={CATEGORIES}
      sort={DEFAULT_SORT}
      selection={new Set()}
      pageSelected="none"
      activeId={null}
      pending={new Set()}
      onSort={vi.fn()}
      onOpen={vi.fn()}
      onToggleReview={vi.fn()}
      onSelect={vi.fn()}
      onSelectPage={vi.fn()}
    />,
  )
  return (merchant: string) => screen.getByText(merchant, { selector: '[data-testid=merchant]' }).closest('tr')!
}

describe('review state', () => {
  it('differs by label, check mark and tint, not by color alone', () => {
    const row = renderRows([
      tx({ merchant: 'Open', reviewed: false }),
      tx({ merchant: 'Done', reviewed: true }),
    ])
    const open = row('Open')
    const done = row('Done')
    expect(within(open).getByText('Review')).toBeInTheDocument()
    expect(within(done).queryByText('Review')).not.toBeInTheDocument()
    expect(within(done).getByRole('button', { name: /needing review/ }).querySelector('svg')).not.toBeNull()
    expect(within(open).getByRole('button', { name: /as reviewed/ }).querySelector('svg')).toBeNull()
    expect(open).toHaveClass('bg-cheddar-wash')
    expect(done).not.toHaveClass('bg-cheddar-wash')
  })
})

describe('amounts', () => {
  it('show direction by sign, color and type', () => {
    renderRows([
      tx({ merchant: 'Expense', amount: '-54.20' }),
      tx({ merchant: 'Income', amount: '2500.00', transaction_type: 'Income' }),
      // Stored negative with type Income reads as income; no type falls back to the sign.
      tx({ merchant: 'Refund', amount: '-18.23', transaction_type: 'Income' }),
      tx({ merchant: 'Untyped', amount: '-7.77', transaction_type: null }),
      tx({ merchant: 'Reimbursed', amount: '50.00', transaction_type: 'Expense' }),
    ])
    const amount = (m: string) => screen.getByText(m).closest('tr')!.querySelector('td:last-child')!
    expect(amount('Expense')).toHaveTextContent('−$54.20')
    expect(amount('Expense')).toHaveClass('text-loss')
    expect(amount('Income')).toHaveTextContent('+$2,500.00')
    expect(amount('Income')).toHaveClass('text-gain')
    expect(amount('Refund')).toHaveTextContent('+$18.23')
    expect(amount('Untyped')).toHaveTextContent('−$7.77')
    expect(amount('Reimbursed')).toHaveTextContent('+$50.00')
    expect(amount('Reimbursed')).toHaveClass('text-gain')
  })
})

describe('row details', () => {
  it('shows the original merchant of an edited one, the category pill, the notes mark and an uncategorized pill', () => {
    const row = renderRows([
      tx({ merchant: 'Uber Eats', original_merchant: 'UBER * EATS PENDING', category: 'Dining', notes: 'team lunch' }),
      tx({ merchant: 'Mystery', original_merchant: 'Mystery', category: null }),
    ])
    const eats = row('Uber Eats')
    expect(eats).toHaveTextContent('UBER * EATS PENDING')
    expect(within(eats).getByText('Dining')).toBeInTheDocument()
    expect(within(eats).getByRole('img', { name: 'Has notes' })).toBeInTheDocument()
    expect(row('Mystery')).toHaveTextContent('Uncategorized')
    expect(within(row('Mystery')).queryByRole('img', { name: 'Has notes' })).not.toBeInTheDocument()
  })

  it('shows two tags and counts the rest', () => {
    const row = renderRows([tx({ merchant: 'Delta', tags: ['flights', 'work', 'trip'] })])
    expect(row('Delta')).toHaveTextContent('#flights')
    expect(row('Delta')).toHaveTextContent('#work')
    expect(row('Delta')).toHaveTextContent('+1')
    expect(row('Delta')).not.toHaveTextContent('#trip')
  })

  it('marks a split transaction', () => {
    const row = renderRows([tx({ merchant: 'Part', split_group_id: 'g1' })])
    expect(within(row('Part')).getByRole('img', { name: 'Split transaction' })).toBeInTheDocument()
  })

  it('marks a recurring transaction, and not others', () => {
    const row = renderRows([
      tx({ merchant: 'Netflix', recurring_transaction_id: 4 }),
      tx({ merchant: 'Cafe' }),
    ])
    expect(within(row('Netflix')).getByRole('img', { name: 'Recurring transaction' })).toBeInTheDocument()
    expect(within(row('Cafe')).queryByRole('img', { name: 'Recurring transaction' })).not.toBeInTheDocument()
  })

  it('shows both icons for a split recurring transaction', () => {
    const row = renderRows([tx({ merchant: 'Both', split_group_id: 'g1', recurring_transaction_id: 4 })])
    expect(within(row('Both')).getByRole('img', { name: 'Split transaction' })).toBeInTheDocument()
    expect(within(row('Both')).getByRole('img', { name: 'Recurring transaction' })).toBeInTheDocument()
  })
})
