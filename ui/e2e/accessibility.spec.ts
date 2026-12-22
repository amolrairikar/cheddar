import { TX } from './data'
import { axe, expect, test } from './fixtures'

test.describe('axe scans', () => {
  test('Transactions page has no contrast or naming violations, with the panel and split view open', async ({ page, transactions }) => {
    await transactions.goto()
    expect((await axe(page)).violations).toEqual([])
    await transactions.openRow(TX.groceries)
    expect((await axe(page)).violations).toEqual([])
    await transactions.splitButton.click()
    await transactions.split.addPart.click()
    expect((await axe(page)).violations).toEqual([])
  })

  test('Dashboard has no contrast or naming violations, with a day hovered and the panel open', async ({ page, dashboard }) => {
    await dashboard.goto()
    expect((await axe(page)).violations).toEqual([])
    await dashboard.hoverDay('Monthly spending', 19)
    await expect(dashboard.tooltip('Monthly spending')).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
    await dashboard.reviewRows().first().getByRole('button').click()
    await expect(dashboard.dialog).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
  })

  test('Reports page has no contrast or naming violations, with the drawer, editor and Cash Flow', async ({ page, reports }) => {
    await reports.goto()
    expect((await axe(page)).violations).toEqual([])
    await reports.tile('Dining').click()
    await expect(reports.drawer).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
    await reports.recent(TX.oliveGarden).click()
    await expect(reports.back('Dining')).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
    await page.keyboard.press('Escape')
    await reports.tab('Cash Flow').click()
    await expect(reports.flows).toBeVisible()
    expect((await axe(page)).violations).toEqual([])
  })

  test('Investments page has no contrast or naming violations', async ({ page, investments }) => {
    await investments.goto()
    expect((await axe(page)).violations).toEqual([])
  })
})

test.describe('keyboard and semantics', () => {
  test('Space on a row checkbox selects the row', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.rowCheckbox(TX.groceries).focus()
    await page.keyboard.press('Space')
    await expect(transactions.rowCheckbox(TX.groceries)).toBeChecked()
    await expect(transactions.bulkBar).toContainText('1 selected')
  })

  test('the review dot, sort headers and pagination work from the keyboard', async ({ page, transactions }) => {
    await transactions.goto()
    await transactions.reviewDot(TX.groceries).focus()
    await page.keyboard.press('Enter')
    await expect(transactions.reviewDot(TX.groceries)).toHaveAccessibleName(`Mark ${TX.groceries} as needing review`)
    await expect(transactions.panel).toHaveCount(0)
    await transactions.sortHeader('Amount').getByRole('button').focus()
    await page.keyboard.press('Enter')
    await expect(transactions.sortHeader('Amount')).toHaveAttribute('aria-sort', /ascending|descending/)
    await transactions.nextPage.focus()
    await page.keyboard.press('Enter')
    await expect(transactions.pageButton(2)).toHaveAttribute('aria-current', 'page')
  })

  test('tabs expose their selected state; the row and page expose current', async ({ transactions }) => {
    await transactions.goto()
    await expect(transactions.tab('All')).toHaveAttribute('aria-selected', 'true')
    await expect(transactions.tab('Reviewed')).toHaveAttribute('aria-selected', 'false')
    await transactions.openRow(TX.groceries)
    await expect(transactions.row(TX.groceries)).toHaveAttribute('aria-current', 'true')
    await expect(transactions.pageButton(1)).toHaveAttribute('aria-current', 'page')
  })

})
