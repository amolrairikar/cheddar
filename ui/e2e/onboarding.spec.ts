import { API, axe, expect, test } from './fixtures'

const USER = {
  user_id: '2f1c1f1e-0000-4000-8000-000000000000',
  first_name: 'Alex',
  email: 'alex@gmail.com',
  pending_folder: 'transactions-pending',
  processed_folder: 'transactions-processed',
  failed_folder: 'transactions-failed',
}

test.beforeEach(async ({ page }) => {
  // The real API checks the mailbox before saving, so stand in for it.
  await page.route(`${API}/user`, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 201, json: USER })
      : route.fulfill({ json: { user: null, secret_key_configured: true } }),
  )
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`onboards and launches the app at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    await page.goto('/#transactions')

    await page.getByLabel('First name').fill('Alex')
    const card = await page.locator('main > div').last().boundingBox()
    expect(card?.width).toBeLessThanOrEqual(520)
    expect((await axe(page)).violations).toEqual([])
    await page.getByRole('button', { name: 'Continue' }).click()

    await page.getByLabel('Email address').fill('alex@gmail.com')
    await page.getByLabel('App password').fill('abcd efgh')
    expect(await fits()).toBe(true)
    expect((await axe(page)).violations).toEqual([])
    await page.getByLabel('App password').press('Enter')

    await expect(page.getByLabel('Pending')).toHaveValue('transactions-pending')
    expect((await axe(page)).violations).toEqual([])
    await page.getByRole('button', { name: 'Finish' }).click()

    await expect(page.getByRole('heading', { name: 'You’re all set, Alex' })).toBeVisible()
    expect(await fits()).toBe(true)
    expect((await axe(page)).violations).toEqual([])
    await page.getByRole('button', { name: 'Launch app' }).click()
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await expect(page).toHaveURL(/#dashboard$/)
  })
}
