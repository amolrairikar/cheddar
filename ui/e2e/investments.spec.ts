import { API_URL, INVESTMENT_ACCOUNTS } from './data'
import { expect, test } from './fixtures'
import { delayRoute, failRouteUntilRecovered } from './mocks'

const { brokerage: BROKERAGE, roth: ROTH } = INVESTMENT_ACCOUNTS

test.describe('layout and chart', () => {
  test.beforeEach(async ({ investments }) => {
    await investments.goto()
  })

  test('renders the growth section, positions and the total of both accounts', async ({ investments }) => {
    await expect(investments.growth).toBeVisible()
    await expect(investments.positions).toBeVisible()
    // Latest snapshot: brokerage 2500 + 950, Roth IRA 1200 + 1080.
    await expect(investments.growth).toContainText('$5,730')
    await expect(investments.positions.getByRole('row').filter({ hasText: /^Total/ })).toContainText('$5,730.00')
  })

  test('changing the range updates the change figure and the chart text alternative', async ({ investments }) => {
    await expect(investments.range('All')).toHaveAttribute('aria-pressed', 'true')
    const all = await investments.growth.innerText()
    await expect(investments.growth).toContainText('all time')
    await expect(investments.chart).toHaveAttribute('aria-label', /all time, from \$/)
    await investments.range('3M').click()
    await expect(investments.growth).toContainText('past 3 months')
    await expect(investments.chart).toHaveAttribute('aria-label', /past 3 months, from \$/)
    expect(await investments.growth.innerText()).not.toBe(all)
    await investments.range('YTD').click()
    await expect(investments.growth).toContainText('year to date')
    await investments.range('1Y').click()
    await expect(investments.growth).toContainText('past year')
  })

  test('hovering the chart shows the date and amount, and leaving removes them', async ({ page, investments }) => {
    const box = await investments.chartPoint()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    const tip = investments.tooltip.getByText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)
    await expect(tip).toBeVisible()
    await expect(investments.tooltip).toContainText('$')
    await page.mouse.move(box.x - 50, box.y - 50)
    await expect(tip).toBeHidden()
  })

})

test.describe('positions by account', () => {
  test.beforeEach(async ({ investments }) => {
    await investments.goto()
  })

  test('both accounts are listed, expanded, with value and share, and no account type', async ({ investments }) => {
    for (const account of [BROKERAGE, ROTH]) {
      await expect(investments.expander(account)).toHaveAttribute('aria-expanded', 'true')
    }
    await expect(investments.positions).toContainText('60% of total')
    await expect(investments.positions).toContainText('40% of total')
    await expect(investments.positions).not.toContainText('Brokerage Brokerage')
  })

  test('position columns and ordering by value', async ({ investments }) => {
    const headers = investments.positions.getByRole('columnheader')
    await expect(headers).toHaveText(['Holding', 'Shares', 'Price', 'Value', 'Allocation'])
    const vti = investments.holding('VTI')
    await expect(vti).toContainText('10')
    await expect(vti).toContainText('$250.00')
    await expect(vti).toContainText('$2,500.00')
    await expect(vti).toContainText('72%')
    await expect(investments.positions.getByRole('progressbar', { name: 'VTI allocation' })).toBeVisible()
    const tickers = await investments.tickers()
    expect(tickers.indexOf('VTI')).toBeLessThan(tickers.indexOf('AAPL'))
    expect(tickers.indexOf('VXUS')).toBeLessThan(tickers.indexOf('BND'))
  })

})

test.describe('rename an account inline', () => {
  test.beforeEach(async ({ investments }) => {
    await investments.goto()
  })

  test('Enter saves, shows the new name and confirms', async ({ investments }) => {
    await investments.rename(BROKERAGE, 'Taxable')
    await expect(investments.friendlyName('Taxable')).toBeVisible()
    await expect(investments.notice.filter({ hasText: `${BROKERAGE} renamed to “Taxable”` })).toBeVisible()
    const stored = await (await fetch(`${API_URL}/positions`)).json()
    expect(JSON.stringify(stored)).toContain('Taxable')
  })

  test('clearing the name removes the parentheses', async ({ investments }) => {
    await investments.rename(ROTH, '')
    await expect(investments.friendlyName('Roth IRA')).toHaveCount(0)
    await expect(investments.notice.filter({ hasText: 'Name removed' })).toBeVisible()
  })

})

test.describe('states', () => {
  test('shows a loading state while positions load', async ({ page, investments }) => {
    await delayRoute(page, '**/positions?*', 800)
    await page.goto('/#investments')
    await expect(page.getByRole('region', { name: 'Loading investments' })).toBeVisible()
    await expect(investments.growth).toBeVisible()
  })

  test('shows an error and retries on request', async ({ page, investments }) => {
    const api = await failRouteUntilRecovered(page, '**/positions?*')
    await page.goto('/#investments')
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load your investments' })).toBeVisible()
    api.recover()
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(investments.growth).toBeVisible()
  })

  test.describe('no positions', () => {
    test.use({ seed: { positions: false } })

    test('shows the empty state instead of a chart or table', async ({ page, investments }) => {
      await page.goto('/#investments')
      await expect(page.getByText('No investments yet')).toBeVisible()
      await expect(investments.growth).toHaveCount(0)
      await expect(page.getByRole('table')).toHaveCount(0)
    })
  })
})
