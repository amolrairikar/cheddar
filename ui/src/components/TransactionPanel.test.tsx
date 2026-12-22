import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AddPanel, EditPanel } from '@/components/TransactionPanel'
import type { Transaction } from '@/lib/transactions'
import { mockApi, fail } from '@/test/api'
import { CATEGORIES, tx } from '@/test/fixtures'

const shared = () => ({
  categories: CATEGORIES,
  tagSuggestions: [],
  onNewCategory: vi.fn(async (name: string) => name),
  onClose: vi.fn(),
})

function renderEdit(
  transaction: Transaction = tx(),
  onPatch = vi.fn(async () => true),
  onRuleCreated = vi.fn(),
) {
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
      onRuleCreated={onRuleCreated}
      {...props}
    />,
  )
  return { user: userEvent.setup(), onPatch, onSplit, onRuleCreated, ...props }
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


afterEach(() => vi.unstubAllGlobals())

const starbucks = (over: Partial<Transaction> = {}) =>
  tx({
    original_merchant: 'STARBUCKS #4412',
    merchant: 'Starbucks',
    category: 'Dining',
    tags: ['coffee'],
    pinned_fields: ['merchant', 'category', 'tags'],
    ...over,
  })

describe('create rule card', () => {
  it('names the edited fields', () => {
    renderEdit(starbucks({ pinned_fields: ['category'] }))
    expect(screen.getByText('You changed category on this transaction.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create rule' })).toBeInTheDocument()
  })

  it('names several fields', () => {
    renderEdit(starbucks())
    expect(screen.getByText('You changed merchant, category and tags on this transaction.')).toBeInTheDocument()
  })

  it('is not shown without edits, for review alone, or for a split', () => {
    const { unmount } = render(<div />)
    unmount()
    for (const t of [tx(), tx({ pinned_fields: ['reviewed'] }), starbucks({ split_group_id: 'g' })]) {
      const view = render(
        <EditPanel
          transaction={t}
          pending={false}
          onPatch={vi.fn(async () => true)}
          onToggleReview={vi.fn()}
          onDelete={vi.fn()}
          onSplit={vi.fn(async () => true)}
          {...shared()}
        />,
      )
      expect(screen.queryByRole('button', { name: 'Create rule' })).not.toBeInTheDocument()
      view.unmount()
    }
  })

  it('opens the prefilled view, and Cancel returns to the transaction', async () => {
    mockApi({ 'POST /rules/preview': { matched: 11, would_change: 11, unchanged: 0, skipped: 0, sample: [] } })
    const { user } = renderEdit(starbucks())
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    const view = screen.getByRole('region', { name: 'Create rule' })
    expect(within(view).getByLabelText('Name')).toHaveValue('Starbucks')
    expect(within(view).getByLabelText('Value')).toHaveValue('STARBUCKS #4412')
    expect(within(view).getByRole('checkbox', { name: 'Rename merchant' })).toBeChecked()
    expect(within(view).getByRole('checkbox', { name: 'Set category' })).toBeChecked()
    expect(within(view).getByRole('checkbox', { name: 'Add tags' })).toBeChecked()
    expect(within(view).getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked()
    expect(await within(view).findByText('11 transactions match: 11 would change', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(within(view).queryByText(/skipped/)).not.toBeInTheDocument()
    expect(within(view).getByText(/overwrites these fields on matching transactions, including ones you edited by hand/)).toBeInTheDocument()
    await user.click(within(view).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('region', { name: 'Transaction details' })).toBeInTheDocument()
  })

  it('previews the prefilled rule without naming the transaction', async () => {
    const calls = mockApi({ 'POST /rules/preview': { matched: 1, would_change: 1, unchanged: 0, skipped: 0, sample: [] } })
    const { user } = renderEdit(starbucks())
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    await waitFor(() => expect(calls.some((c) => c.path === '/rules/preview')).toBe(true), { timeout: 2000 })
    expect(calls.find((c) => c.path === '/rules/preview')?.body).not.toHaveProperty('from_transaction_id')
  })

  it('creates the rule and returns to the details', async () => {
    const calls = mockApi({
      'POST /rules/preview': { matched: 1, would_change: 1, unchanged: 0, skipped: 0, sample: [] },
      'POST /rules': { rule: { id: 1 }, result: { changed: 11, skipped: 3 } },
    })
    const t = starbucks()
    const { user, onRuleCreated } = renderEdit(t)
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    await user.click(within(screen.getByRole('region', { name: 'Create rule' })).getByRole('button', { name: 'Create rule' }))
    await waitFor(() => expect(onRuleCreated).toHaveBeenCalledOnce())
    expect(calls.find((c) => c.method === 'POST' && c.path === '/rules')?.body).toEqual({
      name: 'Starbucks',
      conditions: [{ field: 'merchant', operator: 'contains', value: 'STARBUCKS #4412' }],
      actions: { fields: { category: 'Dining', merchant: 'Starbucks', tags: ['coffee'] } },
    })
    expect(screen.getByRole('region', { name: 'Transaction details' })).toBeInTheDocument()
  })

  it('stays open with the values when creating fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockApi({
      'POST /rules/preview': { matched: 1, would_change: 1, unchanged: 0, skipped: 0, sample: [] },
      'POST /rules': () => fail(500),
    })
    const { user, onRuleCreated } = renderEdit(starbucks())
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    const view = screen.getByRole('region', { name: 'Create rule' })
    await user.click(within(view).getByRole('button', { name: 'Create rule' }))
    expect(await within(view).findByRole('alert')).toHaveTextContent('Could not create the rule')
    expect(within(view).getByLabelText('Name')).toHaveValue('Starbucks')
    expect(onRuleCreated).not.toHaveBeenCalled()
  })

  it('explains a 422', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockApi({
      'POST /rules/preview': { matched: 1, would_change: 1, unchanged: 0, skipped: 0, sample: [] },
      'POST /rules': () => fail(422),
    })
    const { user } = renderEdit(starbucks())
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    const view = screen.getByRole('region', { name: 'Create rule' })
    await user.click(within(view).getByRole('button', { name: 'Create rule' }))
    expect(await within(view).findByRole('alert')).toHaveTextContent('The rule was not accepted')
  })

  it('goes back with the back button, and closes with Close panel', async () => {
    mockApi({ 'POST /rules/preview': { matched: 0, would_change: 0, unchanged: 0, skipped: 0, sample: [] } })
    const { user, onClose } = renderEdit(starbucks())
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    await user.click(screen.getByRole('button', { name: 'Back to transaction' }))
    expect(screen.getByRole('region', { name: 'Transaction details' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    await user.click(screen.getByLabelText('Name'))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('region', { name: 'Transaction details' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create rule' }))
    await user.click(screen.getByRole('button', { name: 'Close panel' }))
    expect(onClose).toHaveBeenCalled()
  })
})

describe('set by rule note', () => {
  it('names each rule, linked to the Rules page, and its fields', () => {
    renderEdit(
      tx({
        applied_rules: [
          { id: 1, name: 'Coffee', fields: ['category', 'tags'] },
          { id: 2, name: 'Costco', fields: ['split'] },
        ],
      }),
    )
    expect(screen.getByText(/Set by rule/)).toHaveTextContent('Set by rule “Coffee”: category and tags.')
    expect(screen.getByRole('link', { name: '“Coffee”' })).toHaveAttribute('href', '#settings/rules')
    expect(screen.getByText(/Split by rule/)).toHaveTextContent('Split by rule “Costco”.')
  })

  it('is not shown when no rule set anything', () => {
    renderEdit(tx())
    expect(screen.queryByText(/by rule/)).not.toBeInTheDocument()
  })
})

describe('refunds', () => {
  const refund = () => tx({ amount: '50.00', transaction_type: 'Expense' })

  it('keeps a refund positive when its amount is edited', async () => {
    const { user, onPatch } = renderEdit(refund())
    expect(screen.getByText('+$50.00')).toHaveClass('text-gain')
    const amount = screen.getByLabelText('Amount')
    await user.clear(amount)
    await user.type(amount, '45')
    await user.tab()
    expect(onPatch).toHaveBeenCalledWith({ amount: '45' })
  })

  it.each([
    ['a refund', refund(), '25.00', 'Expense'],
    ['a purchase', tx({ amount: '-50.00' }), '-25.00', 'Expense'],
    ['income', tx({ amount: '50.00', transaction_type: 'Income' }), '25.00', 'Income'],
  ])('splits %s into parts of its sign', async (_, transaction, amount, type) => {
    const { user, onSplit } = renderEdit(transaction)
    await user.click(screen.getByRole('button', { name: 'Split transaction' }))
    expect(screen.getByRole('status')).toHaveTextContent('Fully assigned')
    await user.click(screen.getByRole('button', { name: /^Split into/ }))
    const part = expect.objectContaining({ amount, transaction_type: type })
    expect(onSplit).toHaveBeenCalledWith([part, part])
  })
})
