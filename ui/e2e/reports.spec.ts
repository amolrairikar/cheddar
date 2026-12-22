import { TX } from './data'
import { apiTransaction, expect, test } from './fixtures'

test.describe('Reports', () => {
  test('Spending follows the period, and Income shows income', async ({ reports }) => {
    await reports.goto()
    await expect(reports.tile('Mortgage/Rent')).toBeVisible()
    await reports.choose('Period', 'Current month')
    await expect(reports.tile('Mortgage/Rent')).toHaveCount(0)
    await expect(reports.tile('Dining')).toBeVisible()
    await reports.tab('Income').click()
    await expect(reports.tile('Paycheck')).toBeVisible()
  })

  test('a tile shows a tooltip, and its name when there is room', async ({ page, reports }) => {
    await reports.goto()
    await reports.tile('Mortgage/Rent').hover()
    await expect(page.getByRole('tooltip')).toContainText('$1,500.00')
    await expect(reports.tile('Mortgage/Rent')).toContainText('Mortgage/Rent')
  })

  test('a transaction edited in the drawer updates the category', async ({ page, reports }) => {
    await reports.goto()
    await reports.tile('Dining').focus()
    await page.keyboard.press('Enter')
    await reports.recent(TX.oliveGarden).click()
    const amount = reports.drawer.getByLabel('Amount')
    await amount.fill('90')
    await amount.press('Enter')
    await expect.poll(async () => (await apiTransaction(TX.oliveGarden)).amount).toBe('-90')
    await reports.back('Dining').click()
    await expect(reports.recent(TX.oliveGarden)).toContainText('$90.00')
    await page.keyboard.press('Escape')
    await expect(reports.drawer).toHaveCount(0)
  })

  test('Cash Flow shows the months and the flows', async ({ page, reports }) => {
    await reports.goto()
    await reports.tab('Cash Flow').click()
    const rows = page.getByRole('table', { name: 'Cash flow by month' }).getByRole('row')
    await expect(rows).toHaveCount(7)
    await expect(reports.flows.getByRole('img', { name: /^Paycheck: \$2,500\.00/ })).toBeAttached()
    await reports.choose('Months', 'Last 3 months')
    await expect(rows).toHaveCount(4)
  })

  test.describe('window width', () => {
    test.use({ viewport: { width: 2400, height: 1000 } })

    test('the treemap grows past the other pages’ width, up to 760px tall', async ({ page, reports }) => {
      await reports.goto()
      const chart = page.getByRole('region', { name: 'Spending by category' }).locator('.recharts-surface')
      await expect.poll(async () => (await chart.boundingBox())?.width).toBeGreaterThan(1900)
      expect((await chart.boundingBox())?.height).toBeLessThanOrEqual(760)
    })
  })
})
