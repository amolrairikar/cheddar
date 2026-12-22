import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RuleEditor } from '@/components/RuleEditor'
import type { Preview, Rule } from '@/lib/rules'
import { fail, mockApi, type Call } from '@/test/api'
import { CATEGORIES, rule, tx } from '@/test/fixtures'

afterEach(() => vi.unstubAllGlobals())

const OK = { result: { changed: 8, skipped: 2 } }
const PREVIEW: Preview = {
  matched: 14,
  would_change: 10,
  unchanged: 1,
  skipped: 3,
  sample: [
    {
      ...tx({ merchant: 'Starbucks', amount: '-4.15', transaction_date: '2026-12-18' }),
      outcome: 'changes',
      changes: [
        { field: 'category', before: 'Dining', after: 'Coffee' },
        { field: 'tags', before: [], after: ['coffee'] },
      ],
    },
    { ...tx({ id: 2, merchant: 'Starbucks', amount: '-9.80', transaction_date: '2026-12-15' }), outcome: 'unchanged', changes: [] },
    { ...tx({ id: 3, merchant: 'Starbucks', amount: '12.00', transaction_type: 'Income', transaction_date: '2026-12-10' }), outcome: 'skipped', changes: [] },
  ],
}

function setup(existing: Rule | null, routes: Record<string, unknown> = {}) {
  const calls = mockApi({ 'POST /rules/preview': PREVIEW, ...routes })
  const onChanged = vi.fn()
  const onClose = vi.fn()
  render(
    <RuleEditor
      rule={existing}
      categories={CATEGORIES}
      accounts={['Chase Sapphire']}
      tagSuggestions={['trip']}
      onChanged={onChanged}
      onClose={onClose}
    />,
  )
  return { user: userEvent.setup(), calls, onChanged, onClose }
}

const callTo = (calls: Call[], method: string) => calls.find((c) => c.method === method && !c.path.includes('preview'))
const save = (name: string) => screen.getByRole('button', { name })

/** A new rule filled in: merchant contains "shell", category Dining. */
async function fillNew(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name'), 'Gas')
  await user.type(screen.getByLabelText('Value'), 'shell')
  await user.selectOptions(screen.getByLabelText('Category'), 'Dining')
}

describe('conditions', () => {
  it('offers operators per field and two values for between', async () => {
    const { user } = setup(null)
    const operators = () => within(screen.getByLabelText('Operator')).getAllByRole('option').map((o) => o.textContent)
    expect(operators()).toEqual(['contains', 'equals'])
    await user.selectOptions(screen.getByLabelText('Field'), 'Amount')
    expect(operators()).toEqual(['equals', 'between', 'at least', 'at most'])
    expect(screen.queryByLabelText('Minimum')).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Operator'), 'between')
    expect(screen.getByLabelText('Minimum')).toBeInTheDocument()
    expect(screen.getByLabelText('Maximum')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Field'), 'Type')
    expect(screen.getByLabelText('Value')).toHaveValue('Expense')
    await user.selectOptions(screen.getByLabelText('Field'), 'Account')
    expect(operators()).toEqual(['is'])
  })

  it('adds and removes conditions but never removes the last', async () => {
    const { user } = setup(null)
    expect(screen.getByRole('button', { name: 'Remove condition' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Add condition' }))
    expect(screen.getAllByLabelText('Field')).toHaveLength(2)
    await user.click(screen.getAllByRole('button', { name: 'Remove condition' })[0])
    expect(screen.getAllByLabelText('Field')).toHaveLength(1)
  })

  it('stops adding at ten conditions', async () => {
    const { user } = setup(null)
    for (let i = 0; i < 9; i++) await user.click(screen.getByRole('button', { name: 'Add condition' }))
    expect(screen.getAllByLabelText('Field')).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Add condition' })).toBeDisabled()
  })
})

describe('actions', () => {
  it('starts with nothing included, and choosing a value includes its action', async () => {
    const { user } = setup(null)
    expect(screen.getByRole('checkbox', { name: 'Set category' })).not.toBeChecked()
    await user.selectOptions(screen.getByLabelText('Category'), 'Dining')
    expect(screen.getByRole('checkbox', { name: 'Set category' })).toBeChecked()
    await user.type(screen.getByLabelText('Merchant name'), 'S')
    expect(screen.getByRole('checkbox', { name: 'Rename merchant' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Mark reviewed' }))
    expect(screen.getByRole('checkbox', { name: 'Mark reviewed' })).toBeChecked()
    await user.type(screen.getByLabelText('Notes'), 'n')
    expect(screen.getByRole('checkbox', { name: 'Set notes' })).toBeChecked()
    await user.selectOptions(screen.getByLabelText('Type to set'), 'Income')
    expect(screen.getByRole('checkbox', { name: 'Set type' })).toBeChecked()
  })

  it('adds tags', async () => {
    const { user, calls } = setup(null)
    await user.type(screen.getByLabelText('Name'), 'T')
    await user.type(screen.getByLabelText('Value'), 'x')
    await user.type(screen.getByRole('textbox', { name: /tag/i }), 'coffee{Enter}')
    expect(screen.getByRole('checkbox', { name: 'Add tags' })).toBeChecked()
    await user.click(save('Create rule'))
    await waitFor(() => expect(callTo(calls, 'POST')?.body).toMatchObject({ actions: { fields: { tags: ['coffee'] } } }))
  })

  it('edits split parts, with a remainder and a running total', async () => {
    const { user } = setup(null)
    await user.click(screen.getByRole('button', { name: 'Split' }))
    expect(screen.getByText('Total 100%')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Part 1 percent'))
    await user.type(screen.getByLabelText('Part 1 percent'), '70')
    await user.click(screen.getByRole('checkbox', { name: 'Last part takes the remainder' }))
    expect(screen.getByText('Total 70%')).toBeInTheDocument()
    expect(screen.queryByLabelText('Part 2 percent')).not.toBeInTheDocument()
    expect(screen.getByText('Remainder')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add part' }))
    // The new part goes before the remainder.
    expect(screen.getByLabelText('Part 2 percent')).toBeInTheDocument()
    expect(screen.queryByLabelText('Part 3 percent')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove part 2' }))
    expect(screen.queryByLabelText('Part 2 percent')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove part 1' })).toBeDisabled()
  })

  it('adds parts up to twenty', async () => {
    const { user } = setup(null)
    await user.click(screen.getByRole('button', { name: 'Split' }))
    for (let i = 0; i < 18; i++) await user.click(screen.getByRole('button', { name: 'Add part' }))
    expect(screen.getByRole('button', { name: 'Add part' })).toBeDisabled()
  })
})

describe('saving a new rule', () => {
  it('is disabled with the reason until the rule is valid', async () => {
    const { user } = setup(null)
    expect(save('Create rule')).toBeDisabled()
    expect(screen.getByText('Enter a name.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Name'), 'Gas')
    expect(screen.getByText('Enter a merchant to match.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Value'), 'shell')
    expect(screen.getByText('Choose at least one thing for the rule to do.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Category'), 'Dining')
    expect(save('Create rule')).toBeEnabled()
  })

  it('says the percents must total 100', async () => {
    const { user } = setup(null)
    await fillNew(user)
    await user.click(screen.getByRole('button', { name: 'Split' }))
    await user.clear(screen.getByLabelText('Part 1 percent'))
    await user.type(screen.getByLabelText('Part 1 percent'), '40')
    expect(screen.getByText('The percents must total 100.')).toBeInTheDocument()
    expect(save('Create rule')).toBeDisabled()
  })

  it('sends the rule and reports the changes', async () => {
    const { user, calls, onChanged } = setup(null, { 'POST /rules': OK })
    await fillNew(user)
    await user.click(save('Create rule'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(callTo(calls, 'POST')?.body).toEqual({
      name: 'Gas',
      conditions: [{ field: 'merchant', operator: 'contains', value: 'shell' }],
      actions: { fields: { category: 'Dining' } },
    })
  })

  it('sends a split with a remainder and a category', async () => {
    const { user, calls, onChanged } = setup(null, { 'POST /rules': OK })
    await user.type(screen.getByLabelText('Name'), 'Costco')
    await user.type(screen.getByLabelText('Value'), 'costco')
    await user.click(screen.getByRole('button', { name: 'Split' }))
    await user.clear(screen.getByLabelText('Part 1 percent'))
    await user.type(screen.getByLabelText('Part 1 percent'), '70')
    await user.selectOptions(screen.getByLabelText('Part 1 category'), 'Groceries')
    await user.click(screen.getByRole('checkbox', { name: 'Last part takes the remainder' }))
    await user.click(save('Create rule'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(callTo(calls, 'POST')?.body).toMatchObject({
      actions: { split: [{ percent: '70', category: 'Groceries' }, { remainder: true, category: null }] },
    })
  })

  it('stays open with the values and shows an error when the request fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, onChanged } = setup(null, { 'POST /rules': () => fail(500) })
    await fillNew(user)
    await user.click(save('Create rule'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not create the rule')
    expect(onChanged).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Name')).toHaveValue('Gas')
  })

  it('explains a 422', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = setup(null, { 'POST /rules': () => fail(422) })
    await fillNew(user)
    await user.click(save('Create rule'))
    expect(await screen.findByRole('alert')).toHaveTextContent('The rule was not accepted')
  })
})

describe('editing', () => {
  const saved = rule({ id: 4, name: 'Coffee', actions: { fields: { category: 'Dining', tags: ['coffee'] } } })

  it('shows the rule and patches only what changed', async () => {
    const { user, calls, onChanged } = setup(saved, { 'PATCH /rules/4': OK })
    expect(screen.getByLabelText('Name')).toHaveValue('Coffee')
    expect(screen.getByLabelText('Value')).toHaveValue('starbucks')
    expect(screen.getByLabelText('Category')).toHaveValue('Dining')
    expect(screen.getByRole('checkbox', { name: 'Add tags' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Set notes' })).not.toBeChecked()
    await user.type(screen.getByLabelText('Name'), 's')
    await user.click(save('Save changes'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(callTo(calls, 'PATCH')?.body).toEqual({ name: 'Coffees' })
  })

  it('closes without a request when nothing changed', async () => {
    const { user, calls, onClose } = setup(saved)
    await user.click(save('Save changes'))
    expect(onClose).toHaveBeenCalled()
    expect(callTo(calls, 'PATCH')).toBeUndefined()
  })

  it('patches changed actions', async () => {
    const { user, calls, onChanged } = setup(saved, { 'PATCH /rules/4': OK })
    await user.selectOptions(screen.getByLabelText('Category'), 'Groceries')
    await user.click(save('Save changes'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(callTo(calls, 'PATCH')?.body).toEqual({
      actions: { fields: { category: 'Groceries', tags: ['coffee'] } },
    })
  })

  it('Cancel and the close button close without saving', async () => {
    const { user, calls, onClose } = setup(saved)
    await user.type(screen.getByLabelText('Name'), 'x')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Close editor' }))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(callTo(calls, 'PATCH')).toBeUndefined()
  })

  it('fails with an error and keeps the panel', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, onChanged } = setup(saved, { 'PATCH /rules/4': () => fail(500) })
    await user.type(screen.getByLabelText('Name'), 'x')
    await user.click(save('Save changes'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the rule')
    expect(onChanged).not.toHaveBeenCalled()
  })
})

describe('deleting', () => {
  const saved = rule({ id: 4, name: 'Coffee' })

  async function ask(existing = saved, routes: Record<string, unknown> = {}) {
    const result = setup(existing, routes)
    await result.user.click(screen.getByRole('button', { name: 'Delete rule' }))
    return result
  }

  it('asks what to do with the changes', async () => {
    await ask()
    expect(screen.getByRole('alert')).toHaveTextContent('What should happen to the changes it made?')
    for (const name of ['Delete and undo its changes', 'Delete and keep changes', 'Keep the rule'])
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })

  it('deletes and undoes', async () => {
    const { user, calls, onChanged } = await ask(saved, { 'DELETE /rules/4': { changed: 3 } })
    await user.click(screen.getByRole('button', { name: 'Delete and undo its changes' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(callTo(calls, 'DELETE')?.path).toBe('/rules/4')
  })

  it('deletes and keeps the changes', async () => {
    const { user, calls, onChanged } = await ask(saved, { 'DELETE /rules/4?keep_changes=true': { changed: 0 } })
    await user.click(screen.getByRole('button', { name: 'Delete and keep changes' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(callTo(calls, 'DELETE')?.path).toBe('/rules/4?keep_changes=true')
  })

  it('keeps the rule without a request', async () => {
    const { user, calls } = await ask()
    await user.click(screen.getByRole('button', { name: 'Keep the rule' }))
    expect(screen.getByRole('button', { name: 'Delete rule' })).toBeInTheDocument()
    expect(callTo(calls, 'DELETE')).toBeUndefined()
  })

  it('says split transactions stay split', async () => {
    await ask(rule({ id: 5, actions: { split: [{ percent: '50', category: null }, { percent: '50', category: null }] } }))
    expect(screen.getByRole('alert')).toHaveTextContent('Transactions it split stay split')
  })

  it('shows an error and stays open when the delete fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, onChanged } = await ask(saved, { 'DELETE /rules/4': () => fail(500) })
    await user.click(screen.getByRole('button', { name: 'Delete and undo its changes' }))
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => /Could not delete/.test(a.textContent ?? ''))).toBe(true))
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('has no Delete button for a new rule', () => {
    setup(null)
    expect(screen.queryByRole('button', { name: 'Delete rule' })).not.toBeInTheDocument()
  })
})

describe('preview', () => {
  it('leaves skipped out of the summary when nothing is skipped', async () => {
    setup(rule({ id: 4 }), { 'POST /rules/preview': { ...PREVIEW, matched: 11, skipped: 0 } })
    expect(await screen.findByText('11 transactions match: 10 would change, 1 already has these values', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.queryByText(/skipped because/)).not.toBeInTheDocument()
  })

  it('says it appears once the rule is complete, and sends nothing', async () => {
    const { calls } = setup(null)
    expect(screen.getByText('The preview appears once the rule is complete.')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 600))
    expect(calls.filter((c) => c.path === '/rules/preview')).toHaveLength(0)
  })

  it('shows counts and samples for a valid rule, sending rule_id when editing', async () => {
    const { calls } = setup(rule({ id: 4 }))
    expect(
      await screen.findByText(
        '14 transactions match: 10 would change, 1 already has these values, 3 skipped because they are reviewed or already split',
        {},
        { timeout: 2000 },
      ),
    ).toBeInTheDocument()
    const preview = screen.getByRole('group', { name: 'Preview' })
    expect(within(preview).getAllByText(/Starbucks/)).toHaveLength(3)
    expect(within(preview).getByText('Dec 18')).toBeInTheDocument()
    expect(within(preview).getByText('−$4.15')).toBeInTheDocument()
    expect(within(preview).getByText('+$12.00')).toBeInTheDocument()
    expect(within(preview).getByText('Category: Dining → Coffee')).toBeInTheDocument()
    expect(within(preview).getByText('Tags: + coffee')).toBeInTheDocument()
    expect(within(preview).getByText('No change')).toBeInTheDocument()
    expect(within(preview).getByText('Skipped: reviewed or already split')).toBeInTheDocument()
    expect(within(preview).getByText('and 11 more')).toBeInTheDocument()
    expect(calls.find((c) => c.path === '/rules/preview')?.body).toMatchObject({ rule_id: 4 })
  })

  it('says so when nothing matches', async () => {
    setup(rule({ id: 4 }), { 'POST /rules/preview': { matched: 0, would_change: 0, unchanged: 0, skipped: 0, sample: [] } })
    expect(await screen.findByText('No transactions match.', {}, { timeout: 2000 })).toBeInTheDocument()
  })

  it('says it is unavailable and still allows saving', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setup(rule({ id: 4, name: 'Coffee' }), { 'POST /rules/preview': () => fail(500) })
    expect(await screen.findByText('The preview is unavailable. You can still save.', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(save('Save changes')).toBeEnabled()
  })
})
