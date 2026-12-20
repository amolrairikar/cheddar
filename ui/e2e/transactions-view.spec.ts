import { ACCOUNTS, ALL_ACTIVE, DEFAULT_RANGE_LABEL, IN_RANGE, TX } from './data'
import { expect, inDefaultRange, test } from './fixtures'
import { countListRequests, delayRoute, failRouteUntilRecovered } from './mocks'

test.describe('page and loading', () => {
  test('renders the heading, buttons, toolbar, table and footer', async ({ page, transactions }) => {
    await transactions.goto()
    await expect(transactions.syncButton).toBeVisible()
    await expect(transactions.addButton).toBeVisible()
    await expect(transactions.search).toBeVisible()
    await expect(transactions.dateButton).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
    await expect(page.getByRole('link', { name: 'Transactions' })).toHaveAttribute('aria-current', 'page')
  })

  test('shows a skeleton while loading', async ({ page, transactions }) => {
    await delayRoute(page, '**/transactions', 800)
    await page.goto('/#transactions')
    await expect(transactions.loading).toBeVisible()
    await expect(transactions.loading).toHaveCount(0)
    await expect(transactions.rows.first()).toBeVisible()
  })

  test('a failed load shows an error and Try again recovers', async ({ page, transactions }) => {
    const api = await failRouteUntilRecovered(page, '**/transactions')
    await page.goto('/#transactions')
    await expect(page.getByRole('alert').filter({ hasText: 'Transactions could not be loaded.' })).toBeVisible()
    api.recover()
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(transactions.rows.first()).toBeVisible()
  })

  test('requests the list once; searching, filtering, sorting and paging add no requests', async ({
    page,
    transactions,
  }) => {
    const listRequests = countListRequests(page)
    await transactions.goto()
    // Vite's dev server runs effects twice under StrictMode, so count from after the first load.
    const initial = listRequests()
    expect(initial).toBeGreaterThanOrEqual(1)
    await transactions.pageButton(2).click()
    await transactions.setPageSize(10)
    await transactions.sortBy('Amount')
    await transactions.tab('Needs review').click()
    await transactions.search.fill('store')
    await transactions.filterBy('Category', 'Dining')
    await transactions.preset('This year')
    await expect(transactions.dateButton).toHaveText('Jan 1 – Dec 31, 2026')
    expect(listRequests()).toBe(initial)
  })

  test('never lists soft-deleted transactions', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.preset('All time')
    await transactions.setPageSize(50)
    await expect(page.getByText(TX.deleted)).toHaveCount(0)
    await expect(transactions.footerText).toHaveText(`Showing 1–${ALL_ACTIVE} of ${ALL_ACTIVE}`)
  })
})

test.describe('review tabs and status', () => {
  test('All is selected by default and counts match the data', async ({ transactions }) => {
    await transactions.goto()
    await expect(transactions.tab('All')).toHaveAttribute('aria-selected', 'true')
    const rows = await inDefaultRange()
    const unreviewed = rows.filter((t) => !t.reviewed).length
    expect(await transactions.count('All')).toBe(IN_RANGE)
    expect(await transactions.count('Needs review')).toBe(unreviewed)
    expect(await transactions.count('Reviewed')).toBe(IN_RANGE - unreviewed)
  })

  test('Needs review and Reviewed list only their rows', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.setPageSize(50)
    await transactions.tab('Needs review').click()
    await expect(transactions.tab('Needs review')).toHaveAttribute('aria-selected', 'true')
    const n = await transactions.count('Needs review')
    await expect(transactions.rows).toHaveCount(n)
    await expect(page.getByRole('button', { name: /as needing review$/ })).toHaveCount(0)
    await transactions.tab('Reviewed').click()
    await expect(transactions.rows).toHaveCount(await transactions.count('Reviewed'))
    await expect(page.getByRole('button', { name: /^Mark .* as reviewed$/ })).toHaveCount(0)
  })

  test('tab counts follow search and ignore the tabs', async ({ transactions }) => {
    await transactions.goto()
    await transactions.search.fill('uber')
    const matches = (await inDefaultRange()).filter((t) =>
      `${t.merchant} ${t.original_merchant}`.toLowerCase().includes('uber'),
    )
    await expect(transactions.tab('All')).toContainText(String(matches.length))
    expect(await transactions.count('Needs review')).toBe(matches.filter((t) => !t.reviewed).length)
    await transactions.tab('Reviewed').click()
    expect(await transactions.count('All')).toBe(matches.length)
  })

  test('marking a row reviewed moves one from Needs review to Reviewed', async ({ transactions }) => {
    await transactions.goto()
    const [needs, reviewed] = [await transactions.count('Needs review'), await transactions.count('Reviewed')]
    await transactions.reviewDot(TX.groceries).click()
    await expect(transactions.reviewDot(TX.groceries)).toHaveAccessibleName('Mark Whole Foods as needing review')
    expect(await transactions.count('Needs review')).toBe(needs - 1)
    expect(await transactions.count('Reviewed')).toBe(reviewed + 1)
    await expect(transactions.panel).toHaveCount(0)
  })

  test('review state differs by dot, label and tint, not color alone', async ({ transactions }) => {
    await transactions.goto()
    const unreviewed = transactions.row(TX.groceries)
    const reviewed = transactions.row(TX.paycheck)
    await expect(unreviewed.getByText('Review', { exact: true })).toBeVisible()
    await expect(reviewed.getByText('Review', { exact: true })).toHaveCount(0)
    await expect(reviewed.getByRole('button', { name: /needing review/ }).locator('svg')).toBeVisible()
    await expect(unreviewed.getByRole('button', { name: /as reviewed/ }).locator('svg')).toHaveCount(0)
    await expect(unreviewed).toHaveClass(/bg-cheddar-wash/)
    await expect(reviewed).not.toHaveClass(/bg-cheddar-wash/)
  })

  test('Inbox zero shows when nothing needs review', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.reviewEverything()
    await expect(page.getByText('Inbox zero')).toBeVisible()
  })
})

test.describe('search', () => {
  test('matches merchant and original merchant ignoring case', async ({ transactions }) => {
    await transactions.goto()
    await transactions.search.fill('UBER')
    const merchants = await transactions.merchants()
    expect(merchants).toEqual(expect.arrayContaining([TX.uber, TX.uberEats]))
    await transactions.search.fill('pending')
    expect(await transactions.merchants()).toEqual([TX.uberEats])
  })

  test('matches notes and tags', async ({ transactions }) => {
    await transactions.goto()
    await transactions.search.fill('birthday')
    expect((await transactions.merchants()).sort()).toEqual([TX.oliveGarden, 'Party City'])
  })

  test('every word must match', async ({ transactions }) => {
    await transactions.goto()
    await transactions.search.fill('uber transport')
    expect(await transactions.merchants()).toEqual([TX.uber])
  })

  test('matches category, account and amount', async ({ transactions }) => {
    await transactions.goto()
    await transactions.search.fill('delta')
    expect(await transactions.merchants()).toEqual([TX.delta])
    await transactions.search.fill('412')
    expect(await transactions.merchants()).toEqual([TX.delta])
    await transactions.search.fill('checking')
    expect((await transactions.merchants()).sort()).toEqual(['Cash Deposit', TX.paycheck])
  })

  test('an empty search lists everything and nothing matching shows the empty state', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.search.fill('zzzz-no-match')
    await expect(page.getByText('No matching transactions')).toBeVisible()
    await page.getByRole('button', { name: 'Clear search and filters' }).click()
    await expect(transactions.search).toHaveValue('')
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
  })
})

test.describe('filters', () => {
  test('category filter with its chip, and Uncategorized', async ({ transactions }) => {
    await transactions.goto()
    await transactions.filterBy('Category', 'Transport')
    await expect(transactions.chip('Category: Transport')).toBeVisible()
    const transport = (await inDefaultRange((t) => t.category === 'Transport')).length
    await expect(transactions.rows).toHaveCount(transport)
    await transactions.filterBy('Category', 'Uncategorized')
    await expect(transactions.chip('Category: Uncategorized')).toBeVisible()
    const none = (await inDefaultRange((t) => !t.category)).length
    await expect(transactions.rows).toHaveCount(none)
  })

  test('account filter uses friendly names with a fallback to original names', async ({ transactions }) => {
    await transactions.goto()
    await transactions.openSelect('Account')
    await expect(transactions.option(ACCOUNTS.sapphireFriendly)).toBeVisible()
    await expect(transactions.option(ACCOUNTS.capitalOne)).toBeVisible()
    await expect(transactions.option(ACCOUNTS.sapphire)).toHaveCount(0)
    await transactions.option(ACCOUNTS.sapphireFriendly).click()
    await expect(transactions.chip('Account: Sapphire')).toBeVisible()
    const n = (await inDefaultRange((t) => t.original_account_name.startsWith('Chase Sapphire'))).length
    await expect(transactions.footerText).toContainText(`of ${n}`)
  })

  test('tag and type filters', async ({ transactions }) => {
    await transactions.goto()
    await transactions.filterBy('Tag', '#work')
    await expect(transactions.chip('Tag: #work')).toBeVisible()
    expect((await transactions.merchants()).sort()).toEqual([TX.delta, 'Lyft', TX.uber])
    await transactions.removeChip('Tag: #work')
    await expect(transactions.chip('Tag: #work')).toHaveCount(0)
    await transactions.filterBy('Type', 'Income')
    await expect(transactions.chip('Type: Income')).toBeVisible()
    expect((await transactions.merchants()).sort()).toEqual([TX.refund, 'Cash Deposit', TX.paycheck])
  })

  test('filters combine', async ({ transactions }) => {
    await transactions.goto()
    await transactions.filterBy('Category', 'Dining')
    await transactions.filterBy('Type', 'Expenses')
    const dining = (await inDefaultRange((t) => t.category === 'Dining' && t.transaction_type === 'Expense')).length
    await expect(transactions.footerText).toContainText(`of ${dining}`)
    const merchants = await transactions.merchants()
    expect(merchants).not.toContain(TX.paycheck)
  })

  test('Clear all removes chips, the search, and restores the last 30 days', async ({ transactions }) => {
    await transactions.goto()
    await transactions.search.fill('store')
    await transactions.filterBy('Category', 'Dining')
    await transactions.preset('All time')
    await expect(transactions.chips).toBeVisible()
    await transactions.clearAll()
    await expect(transactions.chips).toHaveCount(0)
    await expect(transactions.search).toHaveValue('')
    await expect(transactions.dateButton).toHaveText(DEFAULT_RANGE_LABEL)
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
  })

  test('changing a filter returns to page 1', async ({ transactions }) => {
    await transactions.goto()
    await transactions.pageButton(3).click()
    await expect(transactions.pageButton(3)).toHaveAttribute('aria-current', 'page')
    await transactions.filterBy('Category', 'Dining')
    await expect(transactions.pageButton(1)).toHaveAttribute('aria-current', 'page')
  })

  test('a category filter chip is removable', async ({ transactions }) => {
    await transactions.goto()
    await transactions.filterBy('Category', 'Dining')
    await transactions.removeChip('Category: Dining')
    await expect(transactions.chips).toHaveCount(0)
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
  })
})

test.describe('date range', () => {
  test('defaults to the last 30 days and shows only dates', async ({ transactions }) => {
    await transactions.goto()
    await expect(transactions.dateButton).toHaveText(DEFAULT_RANGE_LABEL)
    await expect(transactions.dateButton).not.toContainText('Last 30 days')
    // Both edges are inclusive.
    await transactions.setPageSize(50)
    expect(await transactions.merchants()).toContain(TX.edgeStart)
    expect(await transactions.merchants()).not.toContain(TX.beforeRange)
  })

  test('the popover lists presets and marks the current one', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.openDatePopover()
    for (const name of ['Last 7 days', 'Last 30 days', 'This month', 'Last month', 'This year', 'All time']) {
      await expect(page.getByRole('button', { name })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('presets apply and close the popover', async ({ transactions }) => {
    await transactions.goto()
    await transactions.preset('This year')
    await expect(transactions.dateButton).toHaveText('Jan 1 – Dec 31, 2026')
    await expect(transactions.datePresets).toHaveCount(0)
    await transactions.preset('All time')
    await expect(transactions.dateButton).toHaveText('All time')
    await expect(transactions.footerText).toContainText(`of ${ALL_ACTIVE}`)
    await transactions.preset('Last 7 days')
    await expect(transactions.dateButton).toHaveText('Dec 13 – Dec 19, 2026')
  })

  test('a custom range works in either click order', async ({ transactions }) => {
    await transactions.goto()
    await transactions.openDatePopover()
    await transactions.pickDecemberRange(5, 12)
    await expect(transactions.dateButton).toHaveText('Dec 5 – Dec 12, 2026')
    await expect(transactions.chip('Date: Dec 5 – Dec 12, 2026')).toBeVisible()
    const listed = await transactions.merchants()
    expect(listed).not.toContain(TX.groceries)
    expect(listed.every((m) => m.startsWith('Store'))).toBe(true)
    await transactions.openDatePopover()
    await transactions.pickDecemberRange(12, 5)
    await expect(transactions.dateButton).toHaveText('Dec 5 – Dec 12, 2026')
  })

  test('Escape and an outside click close the popover', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.openDatePopover()
    await page.keyboard.press('Escape')
    await expect(transactions.datePresets).toHaveCount(0)
    await transactions.openDatePopover()
    await page.getByRole('heading', { name: 'Transactions' }).click()
    await expect(transactions.datePresets).toHaveCount(0)
  })
})

test.describe('table, sort and pagination', () => {
  test('sorts by date, newest first, in day groups with net amounts', async ({ page, transactions }) => {
    await transactions.goto()
    const heading = page.getByRole('row').filter({ hasText: 'Dec 19' }).first()
    await expect(heading).toBeVisible()
    // Dec 19 holds Whole Foods −54.20, Uber −18.23 and Paycheck +2500.00 (all on page 1).
    await expect(heading).toContainText('+$2,427.57')
    const days = await transactions.dayHeadings.allInnerTexts()
    expect(days[0]).toContain('Dec 19')
  })

  test('sorting by Amount toggles direction and drops the day groups', async ({ transactions }) => {
    await transactions.goto()
    await transactions.sortBy('Amount')
    await expect(transactions.dayHeadings).toHaveCount(0)
    const first = await transactions.merchants()
    await transactions.sortBy('Amount')
    const second = await transactions.merchants()
    expect(second).not.toEqual(first)
    await expect(transactions.sortHeader('Amount')).toHaveAttribute('aria-sort', /ascending|descending/)
  })

  test('sorting by Merchant orders alphabetically', async ({ transactions }) => {
    await transactions.goto()
    await transactions.sortBy('Merchant')
    const names = await transactions.merchants()
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })))
  })

  test('amounts show direction by sign, color and type', async ({ transactions }) => {
    await transactions.goto()
    await transactions.setPageSize(50)
    const amount = (m: string) => transactions.row(m).locator('td').last()
    await expect(amount(TX.groceries)).toHaveText('−$54.20')
    await expect(amount(TX.groceries)).toHaveClass(/text-loss/)
    await expect(amount(TX.paycheck)).toHaveText('+$2,500.00')
    await expect(amount(TX.paycheck)).toHaveClass(/text-gain/)
    // Stored -18.23 with type Income reads as income; no type uses the sign.
    await expect(amount(TX.refund)).toHaveText('+$18.23')
    await expect(amount(TX.mystery)).toHaveText('−$7.77')
  })

  test('row details: edited merchant, category pill, note indicator, tag overflow', async ({ transactions }) => {
    await transactions.goto()
    const eats = transactions.row(TX.uberEats)
    await expect(eats).toContainText('UBER * EATS PENDING')
    await expect(eats.getByText('Dining', { exact: true })).toBeVisible()
    await expect(transactions.row(TX.oliveGarden).getByRole('img', { name: 'Has notes' })).toBeVisible()
    const delta = transactions.row(TX.delta)
    await expect(delta).toContainText('#flights')
    await expect(delta).toContainText('+1')
    await expect(transactions.row(TX.mystery)).toContainText('Uncategorized')
  })

  test('footer, page numbers and next/previous', async ({ transactions }) => {
    await transactions.goto()
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
    await expect(transactions.pageButton(1)).toHaveAttribute('aria-current', 'page')
    await expect(transactions.pageButton(3)).toBeVisible()
    await expect(transactions.pageButton(4)).toHaveCount(0)
    await transactions.nextPage.click()
    await expect(transactions.footerText).toHaveText(`Showing 16–30 of ${IN_RANGE}`)
    await transactions.pageButton(3).click()
    await expect(transactions.footerText).toHaveText(`Showing 31–41 of ${IN_RANGE}`)
    await expect(transactions.nextPage).toBeDisabled()
    await transactions.previousPage.click()
    await expect(transactions.pageButton(2)).toHaveAttribute('aria-current', 'page')
  })

  test('rows per page, and view changes return to page 1', async ({ transactions }) => {
    await transactions.goto()
    await transactions.setPageSize(25)
    await expect(transactions.footerText).toHaveText(`Showing 1–25 of ${IN_RANGE}`)
    await expect(transactions.rows).toHaveCount(25)
    await transactions.pageButton(2).click()
    await transactions.sortBy('Merchant')
    await expect(transactions.pageButton(1)).toHaveAttribute('aria-current', 'page')
    await transactions.pageButton(2).click()
    await transactions.tab('Needs review').click()
    await expect(transactions.pageButton(1)).toHaveAttribute('aria-current', 'page')
    await transactions.tab('All').click()
    await transactions.pageButton(2).click()
    await transactions.search.fill('store')
    await expect(transactions.footerText).toContainText('Showing 1–')
  })

  test('the footer is hidden when nothing is listed', async ({ transactions }) => {
    await transactions.goto()
    await transactions.search.fill('zzzz-no-match')
    await expect(transactions.footerText).toHaveCount(0)
  })

  test('the header checkbox selects only the current page', async ({ transactions }) => {
    await transactions.goto()
    await transactions.selectAll.check()
    await expect(transactions.bulkBar).toContainText('15 selected')
    await transactions.pageButton(2).click()
    await expect(transactions.bulkBar).toContainText('15 selected')
    await expect(transactions.selectAll).not.toBeChecked()
  })
})

test.describe('many pages', () => {
  test.use({ seed: { extra: 70 } })

  test('shows an ellipsis with more than seven pages', async ({ transactions }) => {
    await transactions.goto()
    await expect(transactions.footerText).toHaveText('Showing 1–15 of 111')
    await expect(transactions.page.getByRole('navigation', { name: 'Pagination' }).getByText('…').first()).toBeVisible()
    await expect(transactions.pageButton(8)).toBeVisible()
    await transactions.pageButton(8).click()
    await expect(transactions.footerText).toHaveText('Showing 106–111 of 111')
  })

  test('deleting the only row on the last page lands on the new last page', async ({ transactions }) => {
    await transactions.goto()
    await transactions.setPageSize(50)
    await transactions.pageButton(3).click()
    await expect(transactions.footerText).toHaveText('Showing 101–111 of 111')
    await transactions.setPageSize(10)
    await transactions.pageButton(12).click()
    await expect(transactions.rows).toHaveCount(1)
    const only = (await transactions.merchants())[0]
    await transactions.rowCheckbox(only).check()
    await transactions.bulkBar.getByRole('button', { name: 'Delete' }).click()
    await expect(transactions.footerText).toHaveText('Showing 101–110 of 110')
    await expect(transactions.pageButton(11)).toHaveAttribute('aria-current', 'page')
  })
})
