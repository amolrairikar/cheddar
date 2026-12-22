import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RulesPage } from '@/components/RulesPage'
import type { Rule } from '@/lib/rules'
import { fail, mockApi } from '@/test/api'
import { CATEGORIES, rule, tx } from '@/test/fixtures'

afterEach(() => vi.unstubAllGlobals())

const coffee = rule({ id: 1, name: 'Coffee', position: 1 })
const gas = rule({
  id: 2,
  name: 'Gas',
  position: 2,
  enabled: false,
  matched_count: 1,
  conditions: [{ field: 'merchant', operator: 'contains', value: 'shell' }],
  actions: { fields: { category: 'Dining', tags: ['car'] } },
})

const OK = { result: { changed: 2, skipped: 0 } }

function api(rules: Rule[], extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /rules': { rules },
    'GET /categories': { categories: CATEGORIES },
    'GET /transactions': { transactions: [tx({ original_account_name: 'Chase Sapphire' })] },
    ...extra,
  })
}

const rows = () => within(screen.getByRole('region', { name: 'Rules' })).getAllByRole('listitem')

describe('list', () => {
  it('shows each rule in order with its position, summary, count and state', async () => {
    api([coffee, gas])
    render(<RulesPage />)
    expect(await screen.findByRole('heading', { name: 'Rules' })).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.queryByText(/Rules run from the top/)).not.toBeInTheDocument()
    const [first, second] = await waitFor(() => {
      const found = rows()
      expect(found).toHaveLength(2)
      return found
    })
    expect(first).toHaveTextContent('1')
    expect(first).toHaveTextContent('Coffee')
    expect(first).toHaveTextContent('Merchant contains “starbucks” → category Dining')
    expect(first).toHaveTextContent('3 matches')
    expect(within(first).getByRole('switch', { name: 'Coffee on' })).toBeChecked()
    expect(second).toHaveTextContent('2')
    expect(second).toHaveTextContent('1 match')
    expect(second).toHaveTextContent('tag car')
    expect(within(second).getByRole('switch', { name: 'Gas on' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'New rule' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Rule editor' })).not.toBeInTheDocument()
  })

  it('disables moving the first rule up and the last down', async () => {
    api([coffee, gas])
    render(<RulesPage />)
    await screen.findByText('Gas')
    expect(screen.getByRole('button', { name: 'Move Coffee up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move Coffee down' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Move Gas down' })).toBeDisabled()
  })

  it('says there are no rules yet', async () => {
    api([])
    render(<RulesPage />)
    expect(await screen.findByText('No rules yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New rule' })).toBeInTheDocument()
  })

  it('shows an error with Retry when loading fails, and Retry loads again', async () => {
    let good = false
    mockApi({
      'GET /rules': () => (good ? { rules: [coffee] } : fail(500)),
      'GET /categories': { categories: [] },
      'GET /transactions': { transactions: [] },
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<RulesPage />)
    expect(await screen.findByText('Rules could not be loaded.')).toBeInTheDocument()
    good = true
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Coffee')).toBeInTheDocument()
  })
})

describe('reordering and switching', () => {
  it('moves a rule up with the full new order and shows it', async () => {
    const calls = api([coffee, gas], {
      'PUT /rules/order': { rules: [{ ...gas, position: 1 }, { ...coffee, position: 2 }] },
    })
    render(<RulesPage />)
    await screen.findByText('Gas')
    await userEvent.click(screen.getByRole('button', { name: 'Move Gas up' }))
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Gas'))
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/rules/order', body: { ids: [2, 1] } })
    expect(rows()[1]).toHaveTextContent('Coffee')
  })

  it('keeps the order and shows an error when a move fails', async () => {
    api([coffee, gas], { 'PUT /rules/order': () => fail(500) })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<RulesPage />)
    await screen.findByText('Gas')
    await userEvent.click(screen.getByRole('button', { name: 'Move Gas up' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not move the rule')
    expect(rows()[0]).toHaveTextContent('Coffee')
  })

  it('switches a rule off with only enabled in the request', async () => {
    let list = [coffee, gas]
    const calls = api([], {
      'GET /rules': () => ({ rules: list }),
      'PATCH /rules/1': () => {
        list = [{ ...coffee, enabled: false }, gas]
        return { rule: list[0], ...OK }
      },
    })
    render(<RulesPage />)
    await screen.findByText('Gas')
    await userEvent.click(screen.getByRole('switch', { name: 'Coffee on' }))
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Coffee on' })).not.toBeChecked())
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ body: { enabled: false } })
  })

  it('shows an error when switching fails', async () => {
    api([coffee], { 'PATCH /rules/1': () => fail(500) })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<RulesPage />)
    await screen.findByText('Coffee')
    await userEvent.click(screen.getByRole('switch', { name: 'Coffee on' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change the rule')
    expect(screen.getByRole('switch', { name: 'Coffee on' })).toBeChecked()
  })
})

describe('panel', () => {
  it('opens for a selected rule, marks the row, and closes on Cancel', async () => {
    api([coffee, gas])
    render(<RulesPage />)
    await userEvent.click(await screen.findByRole('button', { name: /^Coffee/ }))
    const panel = screen.getByRole('complementary', { name: 'Rule editor' })
    expect(within(panel).getByRole('heading', { name: 'Edit rule' })).toBeInTheDocument()
    expect(within(panel).getByLabelText('Name')).toHaveValue('Coffee')
    expect(screen.getByRole('button', { name: /^Coffee/, pressed: true })).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('complementary', { name: 'Rule editor' })).not.toBeInTheDocument()
  })

  it('opens an empty New rule panel from the New rule row', async () => {
    api([coffee])
    render(<RulesPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'New rule' }))
    const panel = screen.getByRole('complementary', { name: 'Rule editor' })
    expect(within(panel).getByRole('heading', { name: 'New rule' })).toBeInTheDocument()
    expect(within(panel).getByLabelText('Name')).toHaveValue('')
    expect(within(panel).getByLabelText('Value')).toHaveValue('')
    expect(within(panel).getByRole('button', { name: 'Create rule' })).toBeDisabled()
  })

  it('creates a rule, closes the panel and loads the list again', async () => {
    let list = [coffee]
    const created = rule({ id: 9, name: 'Gas', position: 2 })
    const calls = api([], {
      'GET /rules': () => ({ rules: list }),
      'POST /rules': () => {
        list = [coffee, created]
        return { rule: created, result: { changed: 8, skipped: 2 } }
      },
    })
    render(<RulesPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'New rule' }))
    const panel = screen.getByRole('complementary', { name: 'Rule editor' })
    await userEvent.type(within(panel).getByLabelText('Name'), 'Gas')
    await userEvent.type(within(panel).getByLabelText('Value'), 'shell')
    await userEvent.selectOptions(within(panel).getByLabelText('Category'), 'Dining')
    await userEvent.click(within(panel).getByRole('button', { name: 'Create rule' }))
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'Gas',
      conditions: [{ field: 'merchant', operator: 'contains', value: 'shell' }],
      actions: { fields: { category: 'Dining' } },
    })
    expect(screen.queryByRole('complementary', { name: 'Rule editor' })).not.toBeInTheDocument()
  })

  it('removes a deleted rule', async () => {
    let list = [coffee, gas]
    const calls = api([], {
      'GET /rules': () => ({ rules: list }),
      'DELETE /rules/2': () => {
        list = [coffee]
        return { changed: 0 }
      },
    })
    render(<RulesPage />)
    await userEvent.click(await screen.findByRole('button', { name: /^Gas/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete rule' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete and undo its changes' }))
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(calls.find((c) => c.method === 'DELETE')?.path).toBe('/rules/2')
  })
})
