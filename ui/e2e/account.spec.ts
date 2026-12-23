import { API, axe, expect, test } from './fixtures'

test('reaches the account page from the sidebar and saves a new name', async ({ page, sidebar }) => {
  await page.goto('/')
  await sidebar.settingsLink('Account').click()
  await expect(page).toHaveURL(/#settings\/account$/)
  await expect(page.getByLabel('Email address')).toHaveValue('alex@example.com')
  expect((await axe(page)).violations).toEqual([])

  // A name change needs no mailbox, so this goes to the real API.
  await page.getByLabel('First name').fill('Sam')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Account saved')).toBeVisible()
  expect((await (await fetch(`${API}/user`)).json()).user.first_name).toBe('Sam')
})
