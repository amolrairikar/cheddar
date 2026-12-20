import { API_URL, INVESTMENT_ACCOUNTS } from './data'
import { expect, test } from './fixtures'
import { delayRoute, failRouteUntilRecovered, respondWith } from './mocks'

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

  test('All is the default range and exactly one range is selected', async ({ investments }) => {
    await expect(investments.range('All')).toHaveAttribute('aria-pressed', 'true')
    for (const r of ['3M', '6M', 'YTD', '1Y'] as const) await expect(investments.range(r)).toHaveAttribute('aria-pressed', 'false')
    await investments.range('3M').click()
    await expect(investments.range('3M')).toHaveAttribute('aria-pressed', 'true')
    await expect(investments.range('All')).toHaveAttribute('aria-pressed', 'false')
    // Pressing the selected range again keeps it selected.
    await investments.range('3M').click()
    await expect(investments.range('3M')).toHaveAttribute('aria-pressed', 'true')
  })

  test('changing the range updates the change figure and the chart text alternative', async ({ investments }) => {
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

  test('the change is positive over a range of rising value', async ({ investments }) => {
    await investments.range('6M').click()
    await expect(investments.growth).toContainText(/\+\$[\d,.]+ \(\+\d+\.\d%\)/)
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

  test('near the right edge the tooltip stays inside the chart area', async ({ page, investments }) => {
    const box = await investments.chartPoint()
    await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2)
    const tooltip = investments.tooltip
    await expect(tooltip.getByText('$').first()).toBeVisible()
    const tip = (await tooltip.locator('div').first().boundingBox())!
    expect(tip.x + tip.width).toBeLessThanOrEqual(box.x + box.width + 1)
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

  test('the friendly name is shown in parentheses only when set', async ({ investments }) => {
    await expect(investments.friendlyName('Roth IRA')).toBeVisible()
    await expect(investments.positions.getByText(`${BROKERAGE}`)).toBeVisible()
    await expect(investments.positions.getByText(/\(Brokerage\)/)).toHaveCount(0)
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

  test('collapsing one account leaves the other unchanged', async ({ investments }) => {
    await investments.expander(BROKERAGE).click()
    await expect(investments.expander(BROKERAGE)).toHaveAttribute('aria-expanded', 'false')
    await expect(investments.positions.getByText('VTI', { exact: true })).toHaveCount(0)
    await expect(investments.positions.getByText('VXUS', { exact: true })).toBeVisible()
    await expect(investments.expander(ROTH)).toHaveAttribute('aria-expanded', 'true')
  })

  test('range buttons and account rows work from the keyboard', async ({ investments }) => {
    await investments.range('6M').focus()
    await investments.page.keyboard.press('Enter')
    await expect(investments.range('6M')).toHaveAttribute('aria-pressed', 'true')
    await investments.expander(ROTH).focus()
    await investments.page.keyboard.press('Space')
    await expect(investments.expander(ROTH)).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('rename an account inline', () => {
  test.beforeEach(async ({ investments }) => {
    await investments.goto()
  })

  test('the editor opens focused with the current name selected and keeps the account expanded', async ({
    investments,
  }) => {
    await investments.editButton(ROTH).click()
    const input = investments.nameInput(ROTH)
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('Roth IRA')
    expect(await input.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe('Roth IRA'.length)
    await expect(investments.saveButton).toBeVisible()
    await expect(investments.cancelButton).toBeVisible()
    await expect(investments.expander(ROTH)).toHaveAttribute('aria-expanded', 'true')
    await expect(investments.positions.getByText('VXUS', { exact: true })).toBeVisible()
  })

  test('Enter saves, shows the new name and confirms', async ({ investments }) => {
    await investments.rename(BROKERAGE, 'Taxable')
    await expect(investments.friendlyName('Taxable')).toBeVisible()
    await expect(investments.notice.filter({ hasText: `${BROKERAGE} renamed to “Taxable”` })).toBeVisible()
    const stored = await (await fetch(`${API_URL}/positions`)).json()
    expect(JSON.stringify(stored)).toContain('Taxable')
  })

  test('the Save button saves', async ({ investments }) => {
    await investments.editButton(BROKERAGE).click()
    await investments.nameInput(BROKERAGE).fill('Main')
    await investments.saveButton.click()
    await expect(investments.friendlyName('Main')).toBeVisible()
  })

  test('clearing the name removes the parentheses', async ({ investments }) => {
    await investments.rename(ROTH, '')
    await expect(investments.friendlyName('Roth IRA')).toHaveCount(0)
    await expect(investments.notice.filter({ hasText: 'Name removed' })).toBeVisible()
  })

  test('Escape and Cancel close the editor without sending anything', async ({ page, investments }) => {
    const puts: string[] = []
    page.on('request', (r) => r.method() !== 'GET' && puts.push(r.url()))
    await investments.editButton(ROTH).click()
    await investments.nameInput(ROTH).fill('Something else')
    await investments.nameInput(ROTH).press('Escape')
    await expect(investments.nameInput(ROTH)).toHaveCount(0)
    await expect(investments.friendlyName('Roth IRA')).toBeVisible()
    await investments.editButton(ROTH).click()
    await investments.nameInput(ROTH).fill('Other')
    await investments.cancelButton.click()
    await expect(investments.friendlyName('Roth IRA')).toBeVisible()
    expect(puts).toEqual([])
  })

  test('the input holds at most 50 characters', async ({ investments }) => {
    await investments.editButton(BROKERAGE).click()
    await investments.nameInput(BROKERAGE).fill('x'.repeat(60))
    await expect(investments.nameInput(BROKERAGE)).toHaveValue('x'.repeat(50))
    await investments.nameInput(BROKERAGE).fill('')
    await investments.page.keyboard.type('y'.repeat(60))
    await expect(investments.nameInput(BROKERAGE)).toHaveValue('y'.repeat(50))
  })

  test('a failed save keeps the editor open with the typed text and shows an error', async ({ page, investments }) => {
    await respondWith(page, '**/positions/accounts/**', 500)
    await investments.rename(BROKERAGE, 'Will fail')
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t save the name' })).toBeVisible()
    await expect(investments.nameInput(BROKERAGE)).toHaveValue('Will fail')
  })

  test('only one editor is open at a time', async ({ investments }) => {
    await investments.editButton(BROKERAGE).click()
    await investments.nameInput(BROKERAGE).fill('Unsaved')
    await investments.editButton(ROTH).click()
    await expect(investments.nameInput(BROKERAGE)).toHaveCount(0)
    await expect(investments.nameInput(ROTH)).toBeVisible()
    await expect(investments.friendlyName('Unsaved')).toHaveCount(0)
  })

  test('the edit button opens the editor from the keyboard', async ({ investments }) => {
    await investments.editButton(BROKERAGE).focus()
    await investments.page.keyboard.press('Enter')
    await expect(investments.nameInput(BROKERAGE)).toBeVisible()
  })
})

test.describe('states', () => {
  test('shows a loading state while positions load', async ({ page, investments }) => {
    await delayRoute(page, '**/positions?*', 800)
    await page.goto('/')
    await expect(page.getByRole('region', { name: 'Loading investments' })).toBeVisible()
    await expect(investments.growth).toBeVisible()
  })

  test('shows an error and retries on request', async ({ page, investments }) => {
    const api = await failRouteUntilRecovered(page, '**/positions?*')
    await page.goto('/')
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load your investments' })).toBeVisible()
    api.recover()
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(investments.growth).toBeVisible()
  })

  test.describe('no positions', () => {
    test.use({ seed: { positions: false } })

    test('shows the empty state instead of a chart or table', async ({ page, investments }) => {
      await page.goto('/')
      await expect(page.getByText('No investments yet')).toBeVisible()
      await expect(investments.growth).toHaveCount(0)
      await expect(page.getByRole('table')).toHaveCount(0)
    })
  })
})
