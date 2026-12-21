import { API_URL } from './data'
import { axe, expect, test } from './fixtures'

test.use({ seed: { recurring: true } })

const apiList = async (): Promise<Record<string, any>[]> =>
  (await (await fetch(`${API_URL}/transactions`)).json()).transactions

const byMerchant = async (merchant: string) => (await apiList()).filter((t) => t.merchant === merchant)

test.describe('marking a transaction recurring', () => {
  test('links the history, narrows to an exact amount, unlinks one row, and switches off', async ({ transactions }) => {
    await transactions.goto()
    await transactions.openRow('Netflix')
    const panel = transactions.panel
    await panel.getByRole('switch', { name: 'Recurring' }).click()
    await expect(panel.getByRole('button', { name: 'Monthly' })).toHaveAttribute('aria-pressed', 'true')
    await expect(panel.getByText('Monthly on the 14th')).toBeVisible()
    await expect(panel.getByText('Marks 3 past transactions as recurring')).toBeVisible()
    await expect(transactions.row('Netflix').getByRole('img', { name: 'Recurring transaction' })).toBeVisible()
    expect((await byMerchant('Netflix')).filter((t) => t.recurring_transaction_id !== null)).toHaveLength(4)

    // An exact amount that no history matches leaves the other rows "Different amount".
    await panel.getByRole('button', { name: 'Exact amount' }).click()
    await expect(panel.getByLabel('Exact amount')).toHaveValue('15.49')
    await panel.getByLabel('Exact amount').fill('9.99')
    await panel.getByLabel('Exact amount').blur()
    await expect(panel.getByText('No past transactions match yet')).toBeVisible()
    await expect(panel.getByText('Different amount').first()).toBeVisible()
    await panel.getByRole('button', { name: 'Any amount' }).click()
    await expect(panel.getByText('Marks 3 past transactions as recurring')).toBeVisible()

    await panel.getByRole('button', { name: 'Unlink Nov 14, 2026' }).click()
    await expect(panel.getByText('Marks 2 past transactions as recurring')).toBeVisible()
    await expect(panel.getByText('Unlinked')).toBeVisible()
    const unlinked = (await byMerchant('Netflix')).find((t) => t.transaction_date === '2026-11-14')!
    expect(unlinked.recurring_transaction_id).toBeNull()

    await panel.getByRole('switch', { name: 'Recurring' }).click()
    await transactions.expectNotice('Recurring turned off; 2 transactions unlinked')
    await expect(panel.getByRole('button', { name: 'Monthly' })).toHaveCount(0)
    await expect(transactions.row('Netflix').getByRole('img', { name: 'Recurring transaction' })).toHaveCount(0)
    expect((await byMerchant('Netflix')).every((t) => t.recurring_transaction_id === null)).toBe(true)
  })

  test('a custom 4th Thursday rule is saved', async ({ transactions }) => {
    await transactions.goto()
    await transactions.openRow('Netflix')
    const panel = transactions.panel
    await panel.getByRole('switch', { name: 'Recurring' }).click()
    await panel.getByRole('button', { name: 'Custom…' }).click()
    await panel.getByRole('button', { name: 'Day of the month' }).click()
    await expect(panel.getByText('Monthly on the 4th Thursday')).toBeVisible()
    const holder = (await byMerchant('Netflix')).find((t) => t.recurrence)!
    expect(holder.recurrence.nth_weekday).toEqual({ nth: 4, weekday: 'thursday' })
  })

  test('opens a transaction by link, and ignores an unknown one', async ({ page, transactions }) => {
    const holderId = (await byMerchant('Rent')).find((t) => t.recurrence)!.id
    await page.goto(`/#transactions?open=${holderId}`)
    await expect(transactions.panel.getByRole('heading', { name: 'Rent' })).toBeVisible()
    await expect(page).toHaveURL(/#transactions$/)
    await page.goto('/#transactions?open=999999')
    await page.reload() // a hash-only change keeps the page, and its open panel
    await expect(transactions.heading).toBeVisible()
    await expect(transactions.panel).toHaveCount(0)
  })
})

test.describe('Recurring page', () => {
  test('shows the month with statuses, a detail card and month navigation', async ({ page, sidebar }) => {
    await page.goto('/#recurring')
    await expect(page.getByRole('heading', { name: 'December 2026' })).toBeVisible()
    await expect(sidebar.link('Recurring')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('button', { name: 'Rent, December 1, 2026, on time' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Allstate Auto, December 15, 2026, late' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Payroll, December 25, 2026, pending' })).toBeVisible()

    await page.getByRole('button', { name: 'Allstate Auto, December 15, 2026, late' }).click()
    const card = page.getByRole('region', { name: 'Occurrence details' })
    await expect(card).toContainText('Late · 4 days')
    await expect(card).toContainText('Not found')
    await expect(card.getByRole('link', { name: 'View transaction' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(page.getByRole('heading', { name: 'January 2027' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Allstate Auto, January 15, 2027, pending' })).toBeVisible()
    await page.getByRole('button', { name: 'Today' }).click()
    await expect(page.getByRole('heading', { name: 'December 2026' })).toBeVisible()
    await page.getByRole('button', { name: 'Previous month' }).click()
    await expect(page.getByRole('button', { name: 'Rent, November 1, 2026, on time' })).toBeVisible()
  })

  test('the list view and Edit recurrence', async ({ page, transactions }) => {
    await page.goto('/#recurring')
    await page.getByRole('button', { name: 'List' }).click()
    await expect(page.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
    const row = page.getByRole('list').getByRole('button', { name: /Rent/ })
    await row.click()
    await expect(row).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('link', { name: 'Edit recurrence' }).click()
    await expect(transactions.panel.getByRole('heading', { name: 'Rent' })).toBeVisible()
    await expect(transactions.panel.getByRole('button', { name: 'Monthly' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('View transaction opens the matched transaction', async ({ page, transactions }) => {
    await page.goto('/#recurring')
    await page.getByRole('button', { name: 'Rent, December 1, 2026, on time' }).click()
    await page.getByRole('link', { name: 'View transaction' }).click()
    await expect(transactions.panel.getByRole('heading', { name: 'Rent' })).toBeVisible()
  })

  test('has no accessibility violations in calendar and list', async ({ page }) => {
    await page.goto('/#recurring')
    await expect(page.getByRole('heading', { name: 'December 2026' })).toBeVisible()
    await page.getByRole('button', { name: 'Allstate Auto, December 15, 2026, late' }).click()
    expect((await axe(page)).violations).toEqual([])
    await page.getByRole('button', { name: 'List' }).click()
    expect((await axe(page)).violations).toEqual([])
  })
})

test.describe('Recurring page without recurring transactions', () => {
  test.use({ seed: {} })

  test('shows the empty state and links to Transactions', async ({ page, transactions }) => {
    await page.goto('/#recurring')
    await expect(page.getByText('No recurring transactions yet')).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
    await page.getByRole('link', { name: 'Go to Transactions' }).click()
    await expect(transactions.heading).toBeVisible()
  })
})
