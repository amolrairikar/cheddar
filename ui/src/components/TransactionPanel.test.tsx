import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AddPanel, EditPanel } from '@/components/TransactionPanel'
import type { Transaction } from '@/lib/transactions'
import { CATEGORIES, tx } from '@/test/fixtures'

const shared = () => ({
  categories: CATEGORIES,
  tagSuggestions: [],
  onNewCategory: vi.fn(async (name: string) => name),
  onClose: vi.fn(),
})

function renderEdit(transaction: Transaction = tx(), onPatch = vi.fn(async () => true)) {
  const onSplit = vi.fn(async () => true)
  const props = shared()
  render(
    <EditPanel
      transaction={transaction}
      pending={false}
      onPatch={onPatch}
      onToggleReview={vi.fn()}
      onDelete={vi.fn()}
      onSplit={onSplit}
      {...props}
    />,
  )
  return { user: userEvent.setup(), onPatch, onSplit, ...props }
}

describe('editing a transaction', () => {
  it('sends only the field that changed', async () => {
    const { user, onPatch } = renderEdit()
    const merchant = screen.getByLabelText('Merchant')
    await user.clear(merchant)
    await user.type(merchant, 'Whole Foods Market')
    await user.tab()
    expect(onPatch).toHaveBeenCalledOnce()
    expect(onPatch).toHaveBeenCalledWith({ merchant: 'Whole Foods Market' })
  })

  it('stores an edited expense amount negative', async () => {
    const { user, onPatch } = renderEdit()
    const amount = screen.getByLabelText('Amount')
    await user.clear(amount)
    await user.type(amount, '20.00')
    await user.tab()
    expect(onPatch).toHaveBeenCalledWith({ amount: '-20.00' })
  })

  it('shows an error and saves nothing for an empty or invalid amount', async () => {
    const { user, onPatch } = renderEdit()
    const amount = screen.getByLabelText('Amount')
    await user.clear(amount)
    await user.tab()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an amount')
    await user.type(amount, 'abc')
    await user.tab()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an amount')
    expect(onPatch).not.toHaveBeenCalled()
  })

  it('shows an error and saves nothing for an empty date', async () => {
    const { user, onPatch } = renderEdit()
    await user.clear(screen.getByLabelText('Date'))
    await user.tab()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid date')
    expect(onPatch).not.toHaveBeenCalled()
  })

  it('shows an error and saves nothing for an empty merchant', async () => {
    const { user, onPatch } = renderEdit()
    await user.clear(screen.getByLabelText('Merchant'))
    await user.tab()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a merchant')
    expect(onPatch).not.toHaveBeenCalled()
  })
})

describe('category picker', () => {
  const offered = () => within(screen.getByRole('group', { name: 'Category' })).getAllByRole('button').map((b) => b.textContent)

  it('offers an expense only Expenses categories and an income only Income categories', () => {
    renderEdit(tx({ category: null }))
    expect(offered()).toEqual(expect.arrayContaining(['Dining', 'Groceries', 'Shopping']))
    expect(offered()).not.toContain('Paycheck')
  })

  it('offers an income only Income categories', () => {
    renderEdit(tx({ amount: '2500.00', transaction_type: 'Income', category: null }))
    expect(offered()).toEqual(expect.arrayContaining(['Paycheck', 'Bonus']))
    expect(offered()).not.toContain('Dining')
  })

  it('keeps a current category from the other group listed, and clears it when chosen again', async () => {
    const { user, onPatch } = renderEdit(tx({ amount: '18.23', transaction_type: 'Income', category: 'Shopping' }))
    expect(screen.getByRole('button', { name: 'Shopping' })).toHaveAttribute('aria-pressed', 'true')
    expect(offered()).not.toContain('Dining')
    await user.click(screen.getByRole('button', { name: 'Shopping' }))
    expect(onPatch).toHaveBeenCalledWith({ category: null })
  })
})

describe('adding a transaction', () => {
  function renderAdd() {
    const onCreate = vi.fn(async () => true)
    const props = shared()
    render(
      <AddPanel
        today="2026-12-20"
        accounts={[{ value: 'Chase Sapphire', label: 'Chase Sapphire' }]}
        onCreate={onCreate}
        {...props}
      />,
    )
    return { user: userEvent.setup(), onCreate, ...props }
  }

  it('lists the categories of the chosen type', async () => {
    const { user } = renderAdd()
    expect(screen.getByRole('button', { name: 'Dining' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Paycheck' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Income' }))
    expect(screen.getByRole('button', { name: 'Paycheck' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Dining' })).not.toBeInTheDocument()
  })

  it('stores income positive and an expense negative', async () => {
    const { user, onCreate } = renderAdd()
    await user.type(screen.getByLabelText('Merchant'), 'Acme')
    await user.type(screen.getByLabelText('Amount'), '12.50')
    await user.click(screen.getByRole('button', { name: 'Income' }))
    await user.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onCreate).toHaveBeenLastCalledWith(expect.objectContaining({ amount: '12.50', transaction_type: 'Income' }))
    await user.click(screen.getByRole('button', { name: 'Expense' }))
    await user.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onCreate).toHaveBeenLastCalledWith(expect.objectContaining({ amount: '-12.50', transaction_type: 'Expense' }))
  })

  it('names what is missing and creates nothing', async () => {
    const { user, onCreate } = renderAdd()
    await user.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(screen.getByText('Enter a merchant')).toBeInTheDocument()
    expect(screen.getByText('Enter an amount greater than zero')).toBeInTheDocument()
    expect(onCreate).not.toHaveBeenCalled()
  })

  it('creates a new category in the group of the chosen type', async () => {
    const { user, onNewCategory } = renderAdd()
    await user.click(screen.getByRole('button', { name: /New/ }))
    await user.type(screen.getByRole('textbox', { name: /category/i }), 'Side Gig{Enter}')
    expect(onNewCategory).toHaveBeenLastCalledWith('Side Gig', 'Expenses')
    await user.click(screen.getByRole('button', { name: 'Income' }))
    await user.click(screen.getByRole('button', { name: /New/ }))
    await user.type(screen.getByRole('textbox', { name: /category/i }), 'Tips{Enter}')
    expect(onNewCategory).toHaveBeenLastCalledWith('Tips', 'Income')
  })
})

// Whole Foods is -54.20, so the parts open at 27.10 each.
describe('split view', () => {
  async function openSplit(onSplit?: ReturnType<typeof vi.fn>) {
    const view = renderEdit()
    if (onSplit) view.onSplit.mockImplementation(onSplit as never)
    await view.user.click(screen.getByRole('button', { name: 'Split transaction' }))
    const part = (n: number) => screen.getByRole('group', { name: `Part ${n}` })
    return {
      ...view,
      part,
      amount: (n: number) => within(part(n)).getByLabelText('Amount'),
      merchant: (n: number) => within(part(n)).getByLabelText('Merchant'),
      status: () => screen.getByRole('status'),
      submit: () => screen.getByRole('button', { name: /^Split into/ }),
    }
  }

  it('opens with two even parts that add up and no remove buttons', async () => {
    const s = await openSplit()
    expect(screen.getByRole('heading', { name: 'Split transaction', level: 2 })).toBeInTheDocument()
    expect(s.amount(1)).toHaveValue('27.10')
    expect(s.amount(2)).toHaveValue('27.10')
    expect(s.merchant(2)).toHaveValue('Whole Foods')
    expect(s.status()).toHaveTextContent('Fully assigned')
    expect(s.submit()).toBeEnabled()
    expect(screen.queryByRole('button', { name: /^Remove part/ })).not.toBeInTheDocument()
  })

  it('blocks submit until the parts add up', async () => {
    const s = await openSplit()
    await s.user.clear(s.amount(1))
    await s.user.type(s.amount(1), '30.00')
    expect(s.status()).toHaveTextContent('$2.90 over')
    expect(s.submit()).toBeDisabled()
    await s.user.clear(s.amount(2))
    await s.user.type(s.amount(2), '24.20')
    expect(s.status()).toHaveTextContent('Fully assigned')
    expect(s.submit()).toBeEnabled()
  })

  it('assigns the remainder to a part', async () => {
    const s = await openSplit()
    await s.user.clear(s.amount(1))
    await s.user.type(s.amount(1), '10.00')
    expect(s.status()).toHaveTextContent('$17.10 left')
    await s.user.click(within(s.part(2)).getByRole('button', { name: /^Assign remaining/ }))
    expect(s.amount(2)).toHaveValue('44.20')
    expect(s.status()).toHaveTextContent('Fully assigned')
  })

  it('adds parts, splits evenly with the extra cents first, and removes a part', async () => {
    const s = await openSplit()
    await s.user.click(screen.getByRole('button', { name: 'Add part' }))
    expect(s.part(3)).toBeInTheDocument()
    expect(s.submit()).toHaveTextContent('Split into 3 transactions')
    await s.user.click(screen.getByRole('button', { name: 'Split evenly' }))
    expect([1, 2, 3].map((n) => (s.amount(n) as HTMLInputElement).value)).toEqual(['18.08', '18.06', '18.06'])
    await s.user.click(screen.getByRole('button', { name: 'Remove part 3' }))
    expect(screen.queryByRole('group', { name: 'Part 3' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove part/ })).not.toBeInTheDocument()
  })

  it('shows an error for an invalid field and blocks submit', async () => {
    const s = await openSplit()
    await s.user.clear(s.merchant(2))
    await s.user.type(s.merchant(2), '  ')
    expect(within(s.part(2)).getByRole('alert')).toHaveTextContent('Enter a merchant')
    expect(s.submit()).toBeDisabled()
  })

  it('submits every part with its own values, the first part keeping the original tags', async () => {
    const s = await openSplit()
    await s.user.clear(s.amount(1))
    await s.user.type(s.amount(1), '40.00')
    await s.user.clear(s.amount(2))
    await s.user.type(s.amount(2), '14.20')
    await s.user.clear(s.merchant(2))
    await s.user.type(s.merchant(2), 'Corner Liquor')
    await s.user.click(s.submit())
    expect(s.onSplit).toHaveBeenCalledWith([
      expect.objectContaining({ merchant: 'Whole Foods', amount: '-40.00', transaction_type: 'Expense' }),
      expect.objectContaining({ merchant: 'Corner Liquor', amount: '-14.20', transaction_type: 'Expense', tags: [] }),
    ])
  })

  it('returns to the details on Cancel and on Escape without saving', async () => {
    const s = await openSplit()
    await s.user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('region', { name: 'Transaction details' })).toBeInTheDocument()
    await s.user.click(screen.getByRole('button', { name: 'Split transaction' }))
    await s.user.type(s.merchant(1), '{Escape}')
    expect(screen.getByRole('region', { name: 'Transaction details' })).toBeInTheDocument()
    expect(s.onSplit).not.toHaveBeenCalled()
  })

  it('stays open when the split is refused', async () => {
    const s = await openSplit(vi.fn(async () => false))
    await s.user.click(s.submit())
    expect(s.onSplit).toHaveBeenCalled()
    expect(screen.getByRole('region', { name: 'Split transaction' })).toBeInTheDocument()
  })
})
