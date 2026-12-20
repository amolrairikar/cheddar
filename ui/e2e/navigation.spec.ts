import { expect, test } from './fixtures'

test.describe('routing and sidebar', () => {
  test('defaults to Investments with its entry marked current', async ({ sidebar, investments }) => {
    await investments.goto()
    await expect(sidebar.link('Investments')).toHaveAttribute('aria-current', 'page')
    await expect(sidebar.link('Transactions')).not.toHaveAttribute('aria-current')
  })

  test('#transactions opens the Transactions page', async ({ sidebar, transactions }) => {
    await transactions.goto()
    await expect(sidebar.link('Transactions')).toHaveAttribute('aria-current', 'page')
    await expect(sidebar.link('Investments')).not.toHaveAttribute('aria-current')
  })

  test('an unknown hash falls back to Investments', async ({ page, investments }) => {
    await page.goto('/#nonsense')
    await expect(investments.growth).toBeVisible()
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
