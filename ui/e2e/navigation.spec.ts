import { expect, test } from './fixtures'

test.describe('routing and sidebar', () => {
  test('defaults to the Dashboard with its entry marked current', async ({ page, sidebar }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
    await expect(sidebar.link('Dashboard')).toHaveAttribute('aria-current', 'page')
    await expect(sidebar.link('Investments')).not.toHaveAttribute('aria-current')
  })

  test('#investments opens Investments with its entry marked current', async ({ sidebar, investments }) => {
    await investments.goto()
    await expect(sidebar.link('Investments')).toHaveAttribute('aria-current', 'page')
    await expect(sidebar.link('Dashboard')).not.toHaveAttribute('aria-current')
  })

  test('#transactions opens the Transactions page', async ({ sidebar, transactions }) => {
    await transactions.goto()
    await expect(sidebar.link('Transactions')).toHaveAttribute('aria-current', 'page')
    await expect(sidebar.link('Investments')).not.toHaveAttribute('aria-current')
  })

  test('the Reports entry opens the Reports page', async ({ page, sidebar, investments, reports }) => {
    await investments.goto()
    await sidebar.link('Reports').click()
    await expect(reports.heading).toBeVisible()
    await expect(page).toHaveURL(/#reports$/)
    await expect(sidebar.link('Reports')).toHaveAttribute('aria-current', 'page')
  })

  test('an unknown hash falls back to the Dashboard', async ({ page }) => {
    await page.goto('/#nonsense')
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
  })

  test('sidebar links switch pages and back/forward follow', async ({ page, sidebar, investments, transactions }) => {
    await investments.goto()
    await sidebar.link('Transactions').click()
    await expect(transactions.heading).toBeVisible()
    await expect(page).toHaveURL(/#transactions$/)
    await sidebar.link('Investments').click()
    await expect(investments.growth).toBeVisible()
    await page.goBack()
    await expect(transactions.heading).toBeVisible()
    await page.goForward()
    await expect(investments.growth).toBeVisible()
  })

  test('the sidebar collapses to an icon rail and expands again', async ({ sidebar, investments }) => {
    await investments.goto()
    await expect(sidebar.wordmark).toBeVisible()
    await sidebar.toggle.click()
    await expect(sidebar.wordmark).toBeHidden()
    // Entries stay reachable by their accessible names.
    await expect(sidebar.link('Transactions')).toBeVisible()
    await sidebar.toggle.click()
    await expect(sidebar.wordmark).toBeVisible()
  })

  test.describe('narrow screen', () => {
    test.use({ viewport: { width: 375, height: 800 } })

    test('the sidebar is an overlay opened from the trigger', async ({ page, sidebar, investments }) => {
      await investments.goto()
      await expect(sidebar.link('Transactions')).toBeHidden()
      await sidebar.toggle.click()
      await expect(sidebar.link('Transactions')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(sidebar.link('Transactions')).toBeHidden()
    })
  })
})

test.describe('window width', () => {
  test.use({ viewport: { width: 2400, height: 1000 } })

  for (const route of ['dashboard', 'transactions', 'investments', 'recurring', 'reports', 'settings/categories', 'settings/rules']) {
    test(`${route} has no width limit`, async ({ page }) => {
      await page.goto(`/#${route}`)
      // The page's container is the last child of main, below the sidebar toggle bar.
      const main = page.getByRole('main')
      const content = main.locator(':scope > div').last()
      await expect(content).toBeVisible()
      expect((await content.boundingBox())?.width).toBe((await main.boundingBox())?.width)
      await expect(content).toHaveCSS('max-width', 'none')
    })
  }
})
