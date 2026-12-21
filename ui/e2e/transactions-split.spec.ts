import { TX } from './data'
import { apiTransaction, apiTransactions, expect, test } from './fixtures'

// Whole Foods is seeded as -54.20, Groceries, on Chase Sapphire.
test.describe('split transaction', () => {
  test.beforeEach(async ({ transactions }) => {
    await transactions.goto()
    await transactions.openRow(TX.groceries)
    await transactions.splitButton.click()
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

  test('a failed split shows an error and changes nothing', async ({ page, transactions }) => {
    await page.route('**/transactions/*/split', (route) => route.fulfill({ status: 500, body: '{}' }))
    const before = await apiTransactions()
    await transactions.split.submitButton.click()
    await transactions.expectNotice('Could not split the transaction. Nothing was changed.')
    await expect(transactions.splitRegion).toBeVisible()
    expect(await apiTransactions()).toEqual(before)
  })
})
