import { ACCOUNTS, TX } from './data'
import { apiCategories, apiTransaction, apiTransactions, expect, test } from './fixtures'
import { failPatches, recordPatches } from './mocks'

const AMOUNT_GROCERIES = '-54.20'

test.describe('bulk actions', () => {
  test.beforeEach(async ({ transactions }) => {
    await transactions.goto()
  })

  test('Mark reviewed applies to every selected row, reports the count and clears the selection', async ({
    transactions,
  }) => {
    const rows = [TX.groceries, TX.uber, TX.uberEats]
    await transactions.bulkSelect(...rows)
    await expect(transactions.bulkBar).toContainText('3 selected')
    await transactions.bulkButton('Mark reviewed').click()
    await transactions.expectNotice('Marked 3 as reviewed')
    await expect(transactions.bulkBar).toHaveCount(0)
    for (const m of rows) expect((await apiTransaction(m)).reviewed).toBe(true)
  })

  test('Set category applies to every selected row', async ({ transactions }) => {
    await transactions.bulkSelect(TX.groceries, TX.uber)
    await transactions.bulkSetCategory('Health & Wellness')
    await transactions.expectNotice('Set category Health & Wellness on 2')
    expect((await apiTransaction(TX.groceries)).category).toBe('Health & Wellness')
    expect((await apiTransaction(TX.uber)).category).toBe('Health & Wellness')
  })

  test('Add tag adds the tag and keeps the existing ones', async ({ transactions }) => {
    await transactions.bulkSelect(TX.uber, TX.groceries)
    await transactions.bulkAddTag('trip')
    await transactions.expectNotice('Added tag #trip to 2')
    expect((await apiTransaction(TX.uber)).tags.sort()).toEqual(['trip', 'work'])
    expect((await apiTransaction(TX.groceries)).tags).toEqual(['trip'])
  })

  test('Delete removes the rows and Undo brings them back', async ({ page, transactions }) => {
    await transactions.bulkSelect(TX.delta, TX.lyft)
    await transactions.bulkButton('Delete').click()
    await transactions.expectNotice('Deleted 2 transactions')
    await expect(page.getByText(TX.delta)).toHaveCount(0)
    await transactions.undoButton.click()
    await expect(transactions.row(TX.delta)).toBeVisible()
    const restored = await apiTransaction(TX.delta)
    expect(restored.tags.sort()).toEqual(['flights', 'trip', 'work'])
    expect(restored.notes).toBe('Conference trip')
  })

  test('Cancel and changing tab clear the selection', async ({ transactions }) => {
    await transactions.bulkSelect(TX.uber)
    await transactions.bulkButton('Cancel').click()
    await expect(transactions.bulkBar).toHaveCount(0)
    await transactions.bulkSelect(TX.uber)
    await transactions.tab('Needs review').click()
    await expect(transactions.bulkBar).toHaveCount(0)
  })

  test('a partial failure keeps the successes and reports the failures', async ({ page, transactions }) => {
    await failPatches(page, 2)
    const rows = [TX.groceries, TX.uber, TX.uberEats]
    await transactions.bulkSelect(...rows)
    await transactions.bulkButton('Mark reviewed').click()
    await transactions.expectNotice('Marked 2 as reviewed; 1 failed')
    const reviewed = (await apiTransactions()).filter((t) => rows.includes(t.merchant) && t.reviewed)
    expect(reviewed).toHaveLength(2)
  })
})

test.describe('detail panel', () => {
  test.beforeEach(async ({ transactions }) => {
    await transactions.goto()
  })

  test('opens from a row, marks it active, closes with the button or Escape and returns focus', async ({
    page,
    transactions,
  }) => {
    const { form } = transactions
    await transactions.openRow(TX.groceries)
    await expect(transactions.row(TX.groceries)).toHaveAttribute('aria-current', 'true')
    await expect(transactions.panel.getByRole('heading', { name: TX.groceries })).toBeVisible()
    await form.closeButton.click()
    await expect(transactions.panel).toHaveCount(0)
    await transactions.openRow(TX.groceries)
    await form.merchant.press('Tab')
    await page.keyboard.press('Escape')
    await expect(transactions.panel).toHaveCount(0)
    await expect(transactions.row(TX.groceries)).toBeFocused()
  })

  test('editing the merchant saves on blur and leaves the original untouched', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.groceries)
    await form.merchant.fill('Whole Foods Market')
    await form.merchant.blur()
    await expect(transactions.row('Whole Foods Market')).toContainText(TX.groceries)
    await expect(form.source.filter({ hasText: TX.groceries })).toBeVisible()
    expect((await apiTransaction('Whole Foods Market')).original_merchant).toBe(TX.groceries)
  })

  test('only changed fields are sent', async ({ page, transactions }) => {
    const bodies = await recordPatches(page)
    await transactions.openRow(TX.groceries)
    await transactions.form.editMerchant('Whole Foods Market')
    await expect.poll(() => bodies.length).toBe(1)
    expect(bodies[0]).toEqual({ merchant: 'Whole Foods Market' })
  })

  test('an invalid or empty amount shows an error and saves nothing', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.groceries)
    await form.amount.fill('')
    await form.amount.blur()
    await expect(form.error('Enter an amount')).toBeVisible()
    expect((await apiTransaction(TX.groceries)).amount).toBe(AMOUNT_GROCERIES)
    await form.editAmount('abc')
    await expect(form.error('Enter an amount')).toBeVisible()
    expect((await apiTransaction(TX.groceries)).amount).toBe(AMOUNT_GROCERIES)
  })

  test('an invalid date shows an error and saves nothing', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.groceries)
    await form.date.fill('')
    await form.date.blur()
    await expect(form.error('Enter a valid date')).toBeVisible()
    expect((await apiTransaction(TX.groceries)).transaction_date).toBe('2026-12-19')
  })

  test('an expense amount edit is stored negative', async ({ transactions }) => {
    await transactions.openRow(TX.groceries)
    await transactions.form.editAmount('20.00')
    await expect(transactions.amountCell(TX.groceries)).toHaveText('−$20.00')
    expect((await apiTransaction(TX.groceries)).amount).toBe('-20.00')
  })

  test('the date can be edited', async ({ transactions }) => {
    await transactions.openRow(TX.groceries)
    await transactions.form.editDate('2026-12-10')
    await expect.poll(async () => (await apiTransaction(TX.groceries)).transaction_date).toBe('2026-12-10')
  })

  test('choosing a category selects it and choosing it again clears it', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.mystery)
    await form.category('Dining').click()
    await expect(form.category('Dining')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await apiTransaction(TX.mystery)).category).toBe('Dining')
    await form.category('Dining').click()
    await expect(form.category('Dining')).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(async () => (await apiTransaction(TX.mystery)).category).toBeNull()
  })

  test('+ New creates a category, assigns it and offers it everywhere', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.mystery)
    await form.newCategory('Pets')
    await expect(form.category('Pets')).toHaveAttribute('aria-pressed', 'true')
    expect((await apiTransaction(TX.mystery)).category).toBe('Pets')
    await transactions.openSelect('Category')
    await expect(transactions.option('Pets')).toBeVisible()
    await transactions.page.keyboard.press('Escape')
    await transactions.bulkSelect(TX.uber)
    await transactions.openSelect('Set category')
    await expect(transactions.option('Pets')).toBeVisible()
  })

  const groupOf = async (name: string) => (await apiCategories()).find((c) => c.name === name)?.group

  const INCOME_ONLY = ['Paycheck', 'Bonus', 'Stock Plan']

  test('the picker offers an expense only Expenses categories and an income only Income categories', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.mystery)
    await expect(form.category('Dining')).toBeVisible()
    for (const name of INCOME_ONLY) await expect(form.category(name)).toHaveCount(0)
    await transactions.openRow(TX.cashDeposit)
    for (const name of INCOME_ONLY) await expect(form.category(name)).toBeVisible()
    await expect(form.category('Dining')).toHaveCount(0)
  })

  test('the picker follows the type chosen in the panel', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.mystery)
    await form.typeButton('Income').click()
    await expect(form.category('Paycheck')).toBeVisible()
    await expect(form.category('Dining')).toHaveCount(0)
    await form.typeButton('Expense').click()
    await expect(form.category('Dining')).toBeVisible()
    await expect(form.category('Paycheck')).toHaveCount(0)
  })

  test('a current category from the other group stays listed and can be cleared', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.refund) // an Income transaction filed under Shopping
    await expect(form.category('Shopping')).toHaveAttribute('aria-pressed', 'true')
    await expect(form.category('Paycheck')).toBeVisible()
    await expect(form.category('Dining')).toHaveCount(0)
    await form.category('Shopping').click()
    await expect.poll(async () => (await apiTransaction(TX.refund)).category).toBeNull()
    await expect(form.category('Shopping')).toHaveCount(0)
  })

  test('the picker while adding follows the chosen type', async ({ transactions }) => {
    const { form } = transactions
    await transactions.addButton.click()
    await expect(form.category('Dining')).toBeVisible()
    await expect(form.category('Paycheck')).toHaveCount(0)
    await form.typeButton('Income').click()
    await expect(form.category('Paycheck')).toBeVisible()
    await expect(form.category('Dining')).toHaveCount(0)
  })

  test('+ New puts the category in Expenses for an expense and in Income for an income', async ({ transactions }) => {
    await transactions.openRow(TX.mystery)
    await transactions.form.newCategory('Pets')
    await expect.poll(() => groupOf('Pets')).toBe('Expenses')
    await transactions.openRow(TX.cashDeposit)
    await transactions.form.newCategory('Interest')
    await expect.poll(() => groupOf('Interest')).toBe('Income')
    await expect.poll(async () => (await apiTransaction(TX.cashDeposit)).category).toBe('Interest')
  })

  test('+ New follows the type chosen in the panel', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.mystery)
    await form.typeButton('Income').click()
    await expect.poll(async () => (await apiTransaction(TX.mystery)).transaction_type).toBe('Income')
    await form.newCategory('Refunds')
    await expect.poll(() => groupOf('Refunds')).toBe('Income')
  })

  test('+ New while adding a transaction follows the chosen type', async ({ transactions }) => {
    const { form } = transactions
    await transactions.addButton.click()
    await form.newCategory('Side Gig')
    await expect.poll(() => groupOf('Side Gig')).toBe('Expenses')
    await form.typeButton('Income').click()
    await form.newCategory('Tips')
    await expect.poll(() => groupOf('Tips')).toBe('Income')
  })

  test('typing an existing category name reuses it', async ({ transactions }) => {
    await transactions.openRow(TX.mystery)
    await transactions.form.newCategory('dining')
    await expect.poll(async () => (await apiTransaction(TX.mystery)).category).toBe('Dining')
    expect((await apiCategories()).filter((c) => c.name.toLowerCase() === 'dining')).toHaveLength(1)
  })

  test('tags: Enter and comma add, Backspace removes the last, suggestions are offered', async ({ transactions }) => {
    const { form } = transactions
    const tags = async () => (await apiTransaction(TX.groceries)).tags.sort()
    await transactions.openRow(TX.groceries)
    await form.addTag('lunch')
    await expect(form.tag('lunch')).toBeVisible()
    await form.tagInput.fill('snack,')
    await expect(form.tag('snack')).toBeVisible()
    await expect.poll(tags).toEqual(['lunch', 'snack'])
    await form.tagInput.press('Backspace')
    await expect(form.tag('snack')).toHaveCount(0)
    await expect.poll(tags).toEqual(['lunch'])
    await expect(form.tagSuggestions).toContainText('#work')
    await form.tag('lunch').click()
    await expect.poll(tags).toEqual([])
  })

  test('notes save on blur and show the row indicator', async ({ transactions }) => {
    await transactions.openRow(TX.groceries)
    await transactions.form.editNotes('Weekly shop')
    await expect(transactions.notesIcon(TX.groceries)).toBeVisible()
    expect((await apiTransaction(TX.groceries)).notes).toBe('Weekly shop')
  })

  test('the type toggle flips direction and display', async ({ transactions }) => {
    await transactions.openRow(TX.groceries)
    await transactions.form.typeButton('Income').click()
    await expect(transactions.amountCell(TX.groceries)).toHaveText('+$54.20')
    expect((await apiTransaction(TX.groceries)).transaction_type).toBe('Income')
  })

  test('Restore original appears only when edited and reverts the edits', async ({ transactions }) => {
    const { form } = transactions
    await transactions.openRow(TX.groceries)
    await expect(form.restoreOriginal).toHaveCount(0)
    await form.merchant.fill('WF Market')
    await form.editAmount('99.00')
    await expect(form.restoreOriginal).toBeVisible()
    await form.restoreOriginal.click()
    await expect(form.restoreOriginal).toHaveCount(0)
    await expect(transactions.amountCell(TX.groceries)).toHaveText('−$54.20')
    expect((await apiTransaction(TX.groceries)).amount).toBe(AMOUNT_GROCERIES)
  })

  test('Mark reviewed saves and closes the panel', async ({ transactions }) => {
    await transactions.openRow(TX.groceries)
    await transactions.form.markReviewedButton.click()
    await expect(transactions.panel).toHaveCount(0)
    await expect(transactions.notice).toHaveCount(0)
    expect((await apiTransaction(TX.groceries)).reviewed).toBe(true)
  })

  test('Delete removes the row and closes the panel', async ({ page, transactions }) => {
    await transactions.openRow(TX.groceries)
    await transactions.form.deleteButton.click()
    await expect(transactions.panel).toHaveCount(0)
    await expect(page.getByText(TX.groceries)).toHaveCount(0)
  })

  test('the Source section shows the original details', async ({ transactions }) => {
    const { source } = transactions.form
    await transactions.openRow(TX.uberEats)
    await expect(source.filter({ hasText: TX.uberEatsOriginal })).toBeVisible()
    await expect(source.filter({ hasText: '−$32.10' })).toBeVisible()
    await expect(source.filter({ hasText: ACCOUNTS.sapphireFriendly })).toBeVisible()
  })

  test.describe('narrow screen', () => {
    test.use({ viewport: { width: 700, height: 900 } })

    test('the panel is a dismissible overlay', async ({ page, transactions }) => {
      await transactions.goto()
      await transactions.row(TX.groceries).click({ position: { x: 100, y: 10 } })
      await expect(page.getByRole('dialog')).toBeVisible()
      await expect(transactions.panel).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })
  })
})

test.describe('add a transaction', () => {
  test.beforeEach(async ({ transactions }) => {
    await transactions.goto()
    await transactions.addButton.click()
    await expect(transactions.panel).toBeVisible()
  })

  test('has the defaults and no status, Source or delete controls', async ({ transactions }) => {
    const { form } = transactions
    await expect(form.date).toHaveValue('2026-12-19')
    await expect(form.typeButton('Expense')).toHaveAttribute('aria-pressed', 'true')
    await expect(form.account).not.toHaveValue('')
    await expect(transactions.panel.getByText('Source')).toHaveCount(0)
    await expect(form.deleteButton).toHaveCount(0)
    await expect(form.cancelButton).toBeVisible()
  })

  test('adds an expense that needs review', async ({ transactions }) => {
    await transactions.form.submitNew({ merchant: 'Corner Bakery', amount: '12.50', category: 'Dining' })
    await transactions.expectNotice('Added Corner Bakery')
    expect(await apiTransaction('Corner Bakery')).toMatchObject({
      amount: '-12.50', transaction_type: 'Expense', category: 'Dining', reviewed: false,
    })
    await expect(transactions.reviewBadge('Corner Bakery')).toBeVisible()
    // The new transaction is shown as an ordinary one.
    await expect(transactions.panel.getByText('Added manually')).toBeVisible()
  })

  test('income is stored positive', async ({ transactions }) => {
    await transactions.form.submitNew({ merchant: 'Side Gig', amount: '300', type: 'Income' })
    await transactions.expectNotice('Added Side Gig')
    expect((await apiTransaction('Side Gig')).amount).toBe('300')
  })

  test('a typed new account name is used', async ({ transactions }) => {
    await transactions.form.submitNew({ merchant: 'Cash Tip', amount: '5', account: 'Cash Wallet' })
    await transactions.expectNotice('Added Cash Tip')
    expect((await apiTransaction('Cash Tip')).original_account_name).toBe('Cash Wallet')
  })

  test('missing fields show what is missing and create nothing', async ({ transactions }) => {
    const { form } = transactions
    const before = (await apiTransactions()).length
    await form.submitButton.click()
    await expect(form.error('Enter a merchant')).toBeVisible()
    await expect(form.error('greater than zero')).toBeVisible()
    await form.submitNew({ merchant: 'Zero Cafe', amount: '0' })
    await expect(form.error('greater than zero')).toBeVisible()
    expect((await apiTransactions()).length).toBe(before)
  })

  test('Cancel and Escape discard the draft', async ({ page, transactions }) => {
    const { form } = transactions
    const before = (await apiTransactions()).length
    await form.merchant.fill('Draft Only')
    await form.cancelButton.click()
    await expect(transactions.panel).toHaveCount(0)
    await transactions.addButton.click()
    await expect(form.merchant).toHaveValue('')
    await page.keyboard.press('Escape')
    await expect(transactions.panel).toHaveCount(0)
    expect((await apiTransactions()).length).toBe(before)
  })

  test('a date outside the range is created but reported hidden', async ({ page, transactions }) => {
    await transactions.form.submitNew({ merchant: 'Old Receipt', amount: '9', date: '2026-01-05' })
    await transactions.expectNotice('It is hidden by the current filters')
    expect((await apiTransaction('Old Receipt')).transaction_date).toBe('2026-01-05')
    await expect(page.getByRole('row').filter({ hasText: 'Old Receipt' })).toHaveCount(0)
  })

  test('Undo removes the added transaction', async ({ page, transactions }) => {
    await transactions.form.submitNew({ merchant: 'Corner Bakery', amount: '12.50' })
    await transactions.undoButton.click()
    await expect(page.getByRole('row').filter({ hasText: 'Corner Bakery' })).toHaveCount(0)
  })
})

test.describe('undo and save failures', () => {
  test.beforeEach(async ({ transactions }) => {
    await transactions.goto()
  })

  test('a single review toggle shows no notice', async ({ transactions }) => {
    await transactions.toggleReview(TX.groceries)
    await expect(transactions.reviewBadge(TX.groceries)).toHaveCount(0)
    expect((await apiTransaction(TX.groceries)).reviewed).toBe(true)
    await expect(transactions.notice).toHaveCount(0)
    await transactions.toggleReview(TX.groceries)
    await expect(transactions.reviewBadge(TX.groceries)).toBeVisible()
    await expect(transactions.notice).toHaveCount(0)
  })

  test('Undo of a bulk review makes the rows need review again', async ({ transactions }) => {
    await transactions.bulkSelect(TX.groceries, TX.uber)
    await transactions.bulkButton('Mark reviewed').click()
    await transactions.expectNotice('Marked 2 as reviewed')
    await transactions.undoButton.click()
    await expect(transactions.reviewBadge(TX.groceries)).toBeVisible()
    expect((await apiTransaction(TX.groceries)).reviewed).toBe(false)
    expect((await apiTransaction(TX.uber)).reviewed).toBe(false)
  })

  test('Undo of a panel edit restores the previous value', async ({ transactions }) => {
    await transactions.openRow(TX.groceries)
    await transactions.form.editAmount('20')
    await expect(transactions.amountCell(TX.groceries)).toHaveText('−$20.00')
    await transactions.undoButton.click()
    await expect(transactions.amountCell(TX.groceries)).toHaveText('−$54.20')
  })

  test('Undo of a bulk category change restores the categories', async ({ transactions }) => {
    await transactions.bulkSelect(TX.groceries)
    await transactions.bulkSetCategory('Health & Wellness')
    await transactions.expectNotice('Set category Health & Wellness on 1')
    await transactions.undoButton.click()
    await expect.poll(async () => (await apiTransaction(TX.groceries)).category).toBe('Groceries')
  })

  test('a failed save shows an error and leaves the row unchanged', async ({ page, transactions }) => {
    await failPatches(page)
    await transactions.toggleReview(TX.groceries)
    await transactions.expectNotice('Could not save the change. Nothing was changed.')
    await expect(transactions.reviewBadge(TX.groceries)).toBeVisible()
    expect((await apiTransaction(TX.groceries)).reviewed).toBe(false)
  })
})
