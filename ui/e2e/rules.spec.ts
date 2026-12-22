import { API_URL, TX } from './data'
import { apiTransaction, axe, expect, test } from './fixtures'

/** Create a rule through the API, matching Mystery Charge unless told otherwise. */
async function apiRule(name: string, actions: object, value = 'mystery'): Promise<{ id: number }> {
  const response = await fetch(`${API_URL}/rules`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      conditions: [{ field: 'merchant', operator: 'contains', value }],
      actions,
    }),
  })
  expect(response.status).toBe(201)
  return (await response.json()).rule
}

const rows = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: 'Rules' }).getByRole('listitem')
const editor = (page: import('@playwright/test').Page) => page.getByRole('complementary', { name: 'Rule editor' })

test.describe('Settings: Rules page', () => {
  test('is reached from the sidebar and starts with no rules', async ({ page }) => {
    await page.goto('/#dashboard')
    await page.getByRole('link', { name: 'Rules' }).click()
    await expect(page).toHaveURL(/#settings\/rules$/)
    await expect(page.getByRole('heading', { name: 'Rules', level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Rules' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText('No rules yet.')).toBeVisible()
    await expect(editor(page)).toHaveCount(0)
  })

  test('creates a rule with a live preview and applies it to past transactions', async ({ page }) => {
    await page.goto('/#settings/rules')
    await page.getByRole('button', { name: 'New rule' }).click()
    await expect(editor(page).getByText('The preview appears once the rule is complete.')).toBeVisible()
    await editor(page).getByLabel('Name', { exact: true }).fill('Mystery spending')
    await editor(page).getByLabel('Value', { exact: true }).fill('mystery')
    await editor(page).getByLabel('Category', { exact: true }).selectOption('Dining')
    await expect(editor(page).getByText('1 transaction matches: 1 would change')).toBeVisible()
    await expect(editor(page).getByText('Mystery Charge')).toBeVisible()
    await editor(page).getByRole('button', { name: 'Create rule' }).click()
    await expect(editor(page)).toHaveCount(0)
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).first()).toContainText('Mystery spending')
    await expect(rows(page).first()).toContainText('1 match')
    expect((await apiTransaction(TX.mystery)).category).toBe('Dining')
  })

  test('a rule overwrites a field edited by hand, and the page has no caption', async ({ page }) => {
    await page.goto('/#settings/rules')
    await expect(page.getByText(/Rules run from the top/)).toHaveCount(0)
    const before = (await apiTransaction(TX.groceries)).category
    expect(before).toBe('Groceries')
    await apiRule('Groceries to dining', { fields: { category: 'Dining' } }, 'whole foods')
    expect((await apiTransaction(TX.groceries)).category).toBe('Dining')
    expect((await apiTransaction(TX.groceries)).pinned_fields).not.toContain('category')
  })

  test('edits a rule and moves its changes with it', async ({ page }) => {
    await apiRule('Mystery', { fields: { category: 'Dining' } })
    await page.goto('/#settings/rules')
    await rows(page).first().getByRole('button', { name: /^Mystery/ }).click()
    await expect(editor(page).getByRole('heading', { name: 'Edit rule' })).toBeVisible()
    await editor(page).getByLabel('Category', { exact: true }).selectOption('Shopping')
    await editor(page).getByRole('button', { name: 'Save changes' }).click()
    await expect(editor(page)).toHaveCount(0)
    expect((await apiTransaction(TX.mystery)).category).toBe('Shopping')
  })

  test('moves a rule up so that it wins, and switches it off', async ({ page }) => {
    await apiRule('First', { fields: { category: 'Dining' } })
    await apiRule('Second', { fields: { category: 'Gas' } })
    expect((await apiTransaction(TX.mystery)).category).toBe('Dining')
    await page.goto('/#settings/rules')
    await expect(rows(page).first()).toContainText('First')
    await page.getByRole('button', { name: 'Move Second up' }).click()
    await expect(rows(page).first()).toContainText('Second')
    await expect.poll(async () => (await apiTransaction(TX.mystery)).category).toBe('Gas')
    await page.getByRole('switch', { name: 'Second on' }).click()
    await expect(page.getByRole('switch', { name: 'Second on' })).not.toBeChecked()
    await expect.poll(async () => (await apiTransaction(TX.mystery)).category).toBe('Dining')
  })

  test('deletes a rule, undoing or keeping its changes', async ({ page }) => {
    await apiRule('Undo me', { fields: { category: 'Dining' } })
    await page.goto('/#settings/rules')
    await rows(page).first().getByRole('button', { name: /^Undo me/ }).click()
    await editor(page).getByRole('button', { name: 'Delete rule' }).click()
    await editor(page).getByRole('button', { name: 'Delete and undo its changes' }).click()
    await expect(rows(page)).toHaveCount(0)
    expect((await apiTransaction(TX.mystery)).category).toBeNull()

    await apiRule('Keep me', { fields: { category: 'Dining' } })
    await page.reload()
    await rows(page).first().getByRole('button', { name: /^Keep me/ }).click()
    await editor(page).getByRole('button', { name: 'Delete rule' }).click()
    await editor(page).getByRole('button', { name: 'Delete and keep changes' }).click()
    await expect(rows(page)).toHaveCount(0)
    expect((await apiTransaction(TX.mystery)).category).toBe('Dining')
  })

  test('has no contrast or naming violations, with the editor open', async ({ page }) => {
    await apiRule('Mystery', { fields: { category: 'Dining' } })
    await page.goto('/#settings/rules')
    await expect(rows(page)).toHaveCount(1)
    expect((await axe(page)).violations).toEqual([])
    await rows(page).first().getByRole('button', { name: /^Mystery/ }).click()
    await expect(editor(page)).toBeVisible()
    await expect(editor(page).getByText('1 transaction matches: 1 already has these values')).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
  })
})

test.describe('Create rule from an edited transaction', () => {
  test('the card appears after an edit, makes a rule, and the panel then says it was set by the rule', async ({
    page,
    transactions,
  }) => {
    await transactions.goto()
    await transactions.openRow(TX.cashDeposit)
    const card = transactions.panel.getByRole('button', { name: 'Create rule' })
    await expect(card).toHaveCount(0)
    await transactions.form.category('Paycheck').click()
    await expect(transactions.panel.getByText('You changed category on this transaction.')).toBeVisible()
    await expect(transactions.notice.filter({ hasText: 'rule' })).toHaveCount(0)
    await card.click()

    const view = page.getByRole('region', { name: 'Create rule' })
    await expect(view.getByLabel('Value', { exact: true })).toHaveValue('Cash Deposit')
    await expect(view.getByText(/overwrites these fields on matching transactions, including ones you edited by hand/)).toBeVisible()
    await expect(view.getByRole('checkbox', { name: 'Set category' })).toBeChecked()
    await expect(view.getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked()
    await expect(view.getByText('1 transaction matches: 1 already has these values')).toBeVisible()
    await view.getByRole('button', { name: 'Create rule' }).click()

    await expect(transactions.panel.getByRole('heading', { name: TX.cashDeposit })).toBeVisible()
    await expect(transactions.notice.filter({ hasText: 'Created Cash Deposit' })).toBeVisible()
    await expect(transactions.notice.getByRole('button', { name: 'View rules' })).toBeVisible()
    await expect(transactions.panel.getByText(/^Set by rule “Cash Deposit”: category\.$/)).toBeVisible()
    await expect(transactions.panel.getByRole('button', { name: 'Create rule' })).toHaveCount(0)

    const rules = await (await fetch(`${API_URL}/rules`)).json()
    expect(rules.rules).toHaveLength(1)
    expect(rules.rules[0].conditions).toEqual([{ field: 'merchant', operator: 'contains', value: 'Cash Deposit' }])
    expect((await apiTransaction(TX.cashDeposit)).applied_rules).toEqual([
      { id: rules.rules[0].id, name: 'Cash Deposit', fields: ['category'] },
    ])

    await transactions.notice.getByRole('button', { name: 'View rules' }).click()
    await expect(page).toHaveURL(/#settings\/rules$/)
    await expect(page.getByRole('region', { name: 'Rules' }).getByRole('listitem')).toHaveCount(1)
  })

  test('shows no card for review alone, and passes an accessibility scan with the card and the view', async ({
    page,
    transactions,
  }) => {
    await transactions.goto()
    await transactions.toggleReview(TX.cashDeposit)
    await transactions.openRow(TX.cashDeposit)
    await expect(transactions.panel.getByText(/You changed .* on this transaction/)).toHaveCount(0)
    await transactions.form.category('Paycheck').click()
    await expect(transactions.panel.getByRole('button', { name: 'Create rule' })).toBeVisible()
    // Scan once the toasts have finished fading in, since mid-fade colors fail the contrast rule.
    for (const toast of await transactions.notice.all()) await expect(toast).toHaveCSS('opacity', '1')
    expect((await axe(page)).violations).toEqual([])
    await transactions.panel.getByRole('button', { name: 'Create rule' }).click()
    await expect(page.getByRole('region', { name: 'Create rule' })).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
    await page.getByRole('region', { name: 'Create rule' }).getByRole('button', { name: 'Cancel' }).click()
    await expect(transactions.panel.getByRole('heading', { name: TX.cashDeposit })).toBeVisible()
  })
})
