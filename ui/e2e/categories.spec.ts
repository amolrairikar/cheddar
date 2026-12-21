import { TX } from './data'
import { apiCategories, apiTransaction, axe, expect, test } from './fixtures'

const countOf = async (name: string) => (await apiCategories()).find((c) => c.name === name)!.transaction_count

test.describe('Settings: Categories page', () => {
  test('shows Income and Expenses sections with each category, its color and count', async ({ categories }) => {
    await categories.goto()
    const income = categories.section('Income')
    await expect(income).toContainText('3 categories')
    for (const name of ['Bonus', 'Paycheck', 'Stock Plan']) await expect(income.getByText(name, { exact: true })).toBeVisible()
    const expenses = categories.section('Expenses')
    await expect(expenses).toContainText('15 categories')
    await expect(expenses.getByText('Mortgage/Rent', { exact: true })).toBeVisible()
    await expect(categories.row('Paycheck')).toContainText('1 transaction')
    await expect(categories.row('Streaming')).toContainText('0 transactions')
    // Ordered by name, ignoring case.
    const names = await expenses.getByRole('button', { name: /transactions?$/ }).evaluateAll((els) =>
      els.map((el) => el.querySelector('span.truncate')?.textContent ?? ''),
    )
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })))
  })

  test('has no header add button, no subtext and no panel until something is selected', async ({ page, categories }) => {
    await categories.goto()
    await expect(page.getByText('Settings', { exact: true }).first()).toBeVisible()
    await expect(categories.editor).toHaveCount(0)
    await expect(page.getByText('Select a category')).toHaveCount(0)
    // The only "Add category" controls are the two rows ending the sections.
    await expect(page.getByRole('button', { name: /^Add category/ })).toHaveCount(2)
    await expect(page.locator('main h1 + *')).toHaveCount(0)
  })

  test('selecting a category opens the editor with its values and a read-only group', async ({ categories }) => {
    await categories.goto()
    await categories.open('Dining')
    await expect(categories.row('Dining')).toHaveAttribute('aria-pressed', 'true')
    await expect(categories.editor.getByRole('heading', { name: 'Edit category' })).toBeVisible()
    await expect(categories.nameField).toHaveValue('Dining')
    await expect(categories.hexField).toHaveValue('#e0742c')
    await expect(categories.editor).toContainText('Expenses')
    await expect(categories.editor.getByRole('radio')).toHaveCount(0)
    await expect(categories.editor.getByRole('button', { name: 'Income' })).toHaveCount(0)
    await categories.cancel.click()
    await expect(categories.editor).toHaveCount(0)
  })

  test('adds a category to the group of the section it was added in', async ({ page, categories }) => {
    await categories.goto()
    await categories.addRow('Income').click()
    await expect(categories.editor.getByRole('heading', { name: 'New category' })).toBeVisible()
    await expect(categories.editor).toContainText('Income')
    await expect(categories.deleteButton).toHaveCount(0)
    await expect(categories.save).toBeDisabled()
    await categories.nameField.fill('  Interest ')
    await categories.editor.getByRole('button', { name: /^Color #/ }).nth(5).click()
    await categories.save.click()
    await expect(categories.editor).toHaveCount(0)
    await expect(page.getByText('Added Interest under Income.')).toBeVisible()
    await expect(categories.section('Income')).toContainText('4 categories')
    await expect(categories.row('Interest')).toContainText('0 transactions')
    const created = (await apiCategories()).find((c) => c.name === 'Interest')
    expect(created).toMatchObject({ group: 'Income', transaction_count: 0 })
    expect(created!.color).toMatch(/^#[0-9a-f]{6}$/)
  })

  test('renaming updates the category on all its transactions and says so first', async ({ page, categories }) => {
    const count = await countOf('Dining')
    expect(count).toBeGreaterThan(0)
    await categories.goto()
    await categories.open('Dining')
    await categories.nameField.fill('Eating Out')
    await expect(categories.editor).toContainText(`Renaming will also update ${count} transactions that use Dining.`)
    await categories.save.click()
    await expect(page.getByText('Saved Eating Out.')).toBeVisible()
    await expect(categories.row('Eating Out')).toContainText(`${count} transactions`)
    await expect(categories.row('Dining')).toHaveCount(0)
    expect((await apiTransaction(TX.oliveGarden)).category).toBe('Eating Out')
    expect((await apiCategories()).some((c) => c.name === 'Dining')).toBe(false)
  })

  test('changing only the color sends only the color', async ({ page, categories }) => {
    const bodies: unknown[] = []
    await page.route('**/categories/*', (route) => {
      if (route.request().method() === 'PATCH') bodies.push(route.request().postDataJSON())
      return route.fallback()
    })
    await categories.goto()
    await categories.open('Gas')
    await categories.hexField.fill('#112233')
    await categories.save.click()
    await expect(page.getByText('Saved Gas.')).toBeVisible()
    expect(bodies).toEqual([{ color: '#112233' }])
    expect((await apiCategories()).find((c) => c.name === 'Gas')!.color).toBe('#112233')
  })

  test('a name with a slash can be edited', async ({ page, categories }) => {
    await categories.goto()
    await categories.open('Mortgage/Rent')
    await categories.hexField.fill('#abcdef')
    await categories.save.click()
    await expect(page.getByText('Saved Mortgage/Rent.')).toBeVisible()
    expect((await apiCategories()).find((c) => c.name === 'Mortgage/Rent')!.color).toBe('#abcdef')
  })

  test('refuses a blank or duplicate name and an invalid hex', async ({ categories }) => {
    await categories.goto()
    await categories.open('Dining')
    await categories.nameField.fill('   ')
    await expect(categories.editor).toContainText('Enter a name.')
    await expect(categories.save).toBeDisabled()
    await categories.nameField.fill('travel')
    await expect(categories.editor).toContainText('A category with this name already exists.')
    await expect(categories.save).toBeDisabled()
    await categories.nameField.fill('bonus')
    await expect(categories.editor).toContainText('A category with this name already exists.')
    await categories.nameField.fill('DINING')
    await expect(categories.save).toBeEnabled()
    await categories.hexField.fill('#12')
    await expect(categories.editor).toContainText('Use a color like #c8553d.')
    await expect(categories.save).toBeDisabled()
  })

  test('choosing a swatch changes the hex field and the preview', async ({ categories }) => {
    await categories.goto()
    await categories.open('Dining')
    await expect(categories.editor.getByRole('button', { name: /^Color #/ })).toHaveCount(40)
    const swatch = categories.editor.getByRole('button', { name: /^Color #/ }).nth(12)
    const hex = (await swatch.getAttribute('aria-label'))!.slice(6)
    await swatch.click()
    await expect(swatch).toHaveAttribute('aria-pressed', 'true')
    await expect(categories.hexField).toHaveValue(hex)
  })

  test('a failed save keeps the panel open with the entered values', async ({ page, categories }) => {
    await page.route('**/categories/*', (route) =>
      route.request().method() === 'PATCH' ? route.fulfill({ status: 500, json: { detail: 'x' } }) : route.fallback(),
    )
    await categories.goto()
    await categories.open('Dining')
    await categories.nameField.fill('Eating Out')
    await categories.save.click()
    await expect(categories.editor.getByRole('alert')).toContainText('Could not save the category')
    await expect(categories.nameField).toHaveValue('Eating Out')
    await expect(categories.row('Dining')).toBeVisible()
  })

  test('deleting asks first and uncategorizes the category\'s transactions', async ({ page, categories }) => {
    const count = await countOf('Transport')
    expect(count).toBeGreaterThan(0)
    await categories.goto()
    await categories.open('Transport')
    await categories.deleteButton.click()
    await expect(categories.editor).toContainText(`Its ${count} transactions will become Uncategorized.`)
    await categories.keepIt.click()
    await expect(categories.deleteButton).toBeVisible()
    expect((await apiCategories()).some((c) => c.name === 'Transport')).toBe(true)
    await categories.deleteButton.click()
    await categories.yesDelete.click()
    await expect(page.getByText('Deleted Transport.')).toBeVisible()
    await expect(categories.row('Transport')).toHaveCount(0)
    await expect(categories.editor).toHaveCount(0)
    expect((await apiCategories()).some((c) => c.name === 'Transport')).toBe(false)
    expect((await apiTransaction(TX.uber)).category).toBeNull()
  })

  test('deleting an unused category says no transactions use it', async ({ categories }) => {
    await categories.goto()
    await categories.open('Streaming')
    await categories.deleteButton.click()
    await expect(categories.editor).toContainText('No transactions use it.')
  })

  test('a deleted default does not come back after a reload', async ({ page, categories }) => {
    await categories.goto()
    await categories.open('Streaming')
    await categories.deleteButton.click()
    await categories.yesDelete.click()
    await page.reload()
    await categories.heading.waitFor()
    await expect(categories.row('Streaming')).toHaveCount(0)
  })

  test('a load failure offers Retry', async ({ page, categories }) => {
    let fail = true
    await page.route('**/categories', (route) => (fail ? route.fulfill({ status: 500, json: {} }) : route.fallback()))
    await page.goto('/#settings/categories')
    await expect(page.getByRole('alert')).toContainText('Categories could not be loaded.')
    fail = false
    await page.getByRole('button', { name: 'Retry' }).click()
    await expect(categories.row('Dining')).toBeVisible()
  })

  test('is keyboard operable and has no contrast or naming violations', async ({ page, categories }) => {
    await categories.goto()
    expect((await axe(page)).violations).toEqual([])
    await categories.row('Dining').focus()
    await page.keyboard.press('Enter')
    await expect(categories.editor).toBeVisible()
    await expect(categories.close).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
    await categories.swatch((await categories.editor.getByRole('button', { name: /^Color #/ }).first().getAttribute('aria-label'))!.slice(6)).focus()
    await page.keyboard.press('Space')
    await expect(categories.editor.getByRole('button', { name: /^Color #/ }).first()).toHaveAttribute('aria-pressed', 'true')
  })
})

test.describe('Settings in the sidebar', () => {
  test('Categories is under a non-link Settings heading and opens the page', async ({ page, sidebar, categories, investments }) => {
    await investments.goto()
    await expect(page.getByText('Settings', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Settings', exact: true })).toHaveCount(0)
    await sidebar.settingsLink('Categories').click()
    await expect(categories.heading).toBeVisible()
    await expect(page).toHaveURL(/#settings\/categories$/)
    await expect(sidebar.settingsLink('Categories')).toHaveAttribute('aria-current', 'page')
    await expect(sidebar.link('Investments')).not.toHaveAttribute('aria-current')
  })

  test('a direct link and the back button work', async ({ page, sidebar, categories, investments }) => {
    await categories.goto()
    await expect(sidebar.settingsLink('Categories')).toHaveAttribute('aria-current', 'page')
    await sidebar.link('Investments').click()
    await expect(investments.growth).toBeVisible()
    await page.goBack()
    await expect(categories.heading).toBeVisible()
  })

  test('stays reachable when the sidebar is collapsed to icons', async ({ sidebar, categories }) => {
    await categories.goto()
    await sidebar.toggle.click()
    await expect(sidebar.settingsLink('Categories')).toBeVisible()
  })
})

