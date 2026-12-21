import { TX } from './data'
import { apiTransaction, apiTransactions, expect, test } from './fixtures'

// Whole Foods is seeded as -54.20, Groceries, on Chase Sapphire.
test.describe('split transaction', () => {
  test.beforeEach(async ({ transactions }) => {
    await transactions.goto()
    await transactions.openRow(TX.groceries)
    await transactions.splitButton.click()
  })

  test('opens with two even parts that add up', async ({ transactions }) => {
    const { split } = transactions
    await expect(transactions.splitRegion.getByRole('heading', { name: 'Split transaction', level: 2 })).toBeVisible()
    await expect(split.amount(1)).toHaveValue('27.10')
    await expect(split.amount(2)).toHaveValue('27.10')
    await expect(split.merchant(2)).toHaveValue(TX.groceries)
    await expect(split.status).toHaveText('Fully assigned')
    await expect(split.submitButton).toBeEnabled()
    await expect(split.removeButton(2)).toHaveCount(0)
  })

  test('submit is blocked until the parts add up', async ({ transactions }) => {
    const { split } = transactions
    await split.amount(1).fill('30.00')
    await expect(split.status).toHaveText('$2.90 over')
    await expect(split.submitButton).toBeDisabled()
    await split.amount(2).fill('24.20')
    await expect(split.status).toHaveText('Fully assigned')
    await expect(split.submitButton).toBeEnabled()
  })

  test('the remainder can be assigned to a part', async ({ transactions }) => {
    const { split } = transactions
    await split.amount(1).fill('10.00')
    await expect(split.status).toHaveText('$17.10 left')
    await split.part(2).getByRole('button', { name: /^Assign remaining/ }).click()
    await expect(split.amount(2)).toHaveValue('44.20')
    await expect(split.status).toHaveText('Fully assigned')
  })

  test('parts can be added, split evenly with the extra cents on the first, and removed', async ({ transactions }) => {
    const { split } = transactions
    await split.addPart.click()
    await expect(split.part(3)).toBeVisible()
    await expect(split.submitButton).toHaveText('Split into 3 transactions')
    await split.splitEvenly.click()
    await expect(split.amount(1)).toHaveValue('18.08')
    await expect(split.amount(2)).toHaveValue('18.06')
    await expect(split.amount(3)).toHaveValue('18.06')
    await split.removeButton(3).click()
    await expect(split.part(3)).toHaveCount(0)
    await expect(split.removeButton(2)).toHaveCount(0)
  })

  test('invalid fields show an error and block submit', async ({ transactions }) => {
    const { split } = transactions
    await split.merchant(2).fill('  ')
    await expect(split.part(2).getByRole('alert')).toHaveText('Enter a merchant')
    await expect(split.submitButton).toBeDisabled()
  })

  test('splitting saves every part with its own attributes and Undo reverts it', async ({ transactions }) => {
    const { split } = transactions
    await split.amount(1).fill('40.00')
    await split.amount(2).fill('14.20')
    await split.merchant(2).fill('Corner Liquor')
    await split.category(2, 'Alcohol & Bars').click()
    await split.addTag(2, 'party')
    await split.submitButton.click()

    await transactions.expectNotice('Split into 2 transactions')
    await expect(transactions.splitRegion).toHaveCount(0)
    await expect(transactions.row('Corner Liquor').getByRole('img', { name: 'Split transaction' })).toBeVisible()
    await expect(transactions.row(TX.groceries).getByRole('img', { name: 'Split transaction' })).toBeVisible()
    const first = await apiTransaction(TX.groceries)
    const second = await apiTransaction('Corner Liquor')
    expect([first.amount, second.amount]).toEqual(['-40.00', '-14.20'])
    expect(second).toMatchObject({ category: 'Alcohol & Bars', tags: ['party'], manual: true, reviewed: false })
    expect(first.original_amount).toBe('-54.20')
    expect(first.split_group_id).toBeTruthy()
    expect(second.split_group_id).toBe(first.split_group_id)

    await transactions.undoButton.click()
    await expect(transactions.row('Corner Liquor')).toHaveCount(0)
    await expect(transactions.row(TX.groceries).getByRole('img', { name: 'Split transaction' })).toHaveCount(0)
    const restored = await apiTransaction(TX.groceries)
    expect(restored).toMatchObject({ amount: '-54.20', category: 'Groceries', split_group_id: null })
  })

  test('Cancel and Escape return to the details without saving', async ({ page, transactions }) => {
    const before = (await apiTransactions()).length
    await transactions.split.amount(1).fill('1.00')
    await transactions.split.cancelButton.click()
    await expect(transactions.splitRegion).toHaveCount(0)
    await expect(transactions.panel).toBeVisible()
    await transactions.splitButton.click()
    await transactions.split.merchant(1).press('Escape')
    await expect(transactions.splitRegion).toHaveCount(0)
    await expect(transactions.panel).toBeVisible()
    expect((await apiTransactions()).length).toBe(before)
    await expect(page.getByRole('button', { name: 'Split transaction' })).toBeVisible()
  })

  test('a failed split shows an error and changes nothing', async ({ page, transactions }) => {
    await page.route('**/transactions/*/split', (route) => route.fulfill({ status: 500, body: '{}' }))
    const before = await apiTransactions()
    await transactions.split.submitButton.click()
    await transactions.expectNotice('Could not split the transaction. Nothing was changed.')
    await expect(transactions.splitRegion).toBeVisible()
    expect(await apiTransactions()).toEqual(before)
  })
})
