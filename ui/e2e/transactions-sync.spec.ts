import { ACCOUNTS, ALL_ACTIVE, IN_RANGE, TX } from './data'
import { apiTransactions, expect, test } from './fixtures'
import {
  apiCreate,
  mockRefresh,
  mockRefreshError,
  mockRefreshPending,
  mockRefreshUnreachable,
} from './mocks'

// POST /refresh is mocked throughout: the real one needs a mailbox.
test.describe('Sync Transactions', () => {
  test.beforeEach(async ({ transactions }) => {
    await transactions.goto()
  })

  test('success reports the count and reloads, showing rows that arrived', async ({ page, transactions }) => {
    await mockRefresh(page, {
      parsed: 3,
      beforeReply: async () => {
        for (const merchant of ['Synced A', 'Synced B', 'Synced C']) {
          await apiCreate({ merchant, amount: '-3.00', date: '2026-12-19', account: ACCOUNTS.capitalOne })
        }
      },
    })
    await transactions.syncButton.click()
    await transactions.expectNotice('Synced 3 new transactions')
    await expect(transactions.row('Synced A')).toBeVisible()
    await expect(transactions.footerText).toContainText(`of ${IN_RANGE + 3}`)
    await expect(transactions.loading).toHaveCount(0)
    await expect(transactions.syncButton).toBeEnabled()
  })

  test('0 new transactions leaves the list unchanged', async ({ page, transactions }) => {
    await mockRefresh(page)
    await transactions.syncButton.click()
    await transactions.expectNotice('Synced 0 new transactions')
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
  })

  test('mentions emails that could not be parsed', async ({ page, transactions }) => {
    await mockRefresh(page, { parsed: 2, failed: 1 })
    await transactions.syncButton.click()
    await transactions.expectNotice('Synced 2 new transactions; 1 email could not be parsed')
  })

  test('the close control sits inside the notice', async ({ page, transactions }) => {
    await mockRefresh(page, { parsed: 1 })
    await transactions.syncButton.click()
    await transactions.expectNotice('Synced 1 new transaction')
    const box = await transactions.notice.boundingBox()
    const close = await transactions.notice.getByRole('button', { name: /close/i }).boundingBox()
    expect(box).not.toBeNull()
    expect(close).not.toBeNull()
    expect(close!.x).toBeGreaterThanOrEqual(box!.x)
    expect(close!.y).toBeGreaterThanOrEqual(box!.y)
    expect(close!.x + close!.width).toBeLessThanOrEqual(box!.x + box!.width)
    expect(close!.y + close!.height).toBeLessThanOrEqual(box!.y + box!.height)
    expect(close!.x).toBeGreaterThan(box!.x + box!.width / 2)
  })

  test('the notice has a close control that dismisses it', async ({ page, transactions }) => {
    await mockRefresh(page, { parsed: 1 })
    await transactions.syncButton.click()
    await transactions.expectNotice('Synced 1 new transaction')
    await transactions.notice.getByRole('button', { name: /close/i }).click()
    await expect(transactions.notice).toHaveCount(0)
  })

  test('while in flight the button is disabled and a second click sends nothing', async ({ page, transactions }) => {
    const refresh = await mockRefreshPending(page)
    await transactions.syncButton.click()
    await expect(transactions.syncButton).toHaveText('Syncing…')
    await expect(transactions.syncButton).toBeDisabled()
    await transactions.syncButton.click({ force: true })
    expect(refresh.requests()).toBe(1)
    refresh.release()
    await expect(transactions.syncButton).toHaveText('Sync Transactions')
    await expect(transactions.syncButton).toBeEnabled()
    expect(refresh.requests()).toBe(1)
  })

  test('409 says a sync is already in progress', async ({ page, transactions }) => {
    await mockRefreshError(page, 409, 'a refresh is already in progress')
    await transactions.syncButton.click()
    await transactions.expectNotice('A sync is already in progress.')
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
    await expect(transactions.syncButton).toBeEnabled()
  })

  test('a server error shows an error notice and leaves the list alone', async ({ page, transactions }) => {
    await mockRefreshError(page, 502, 'imap down')
    await transactions.syncButton.click()
    await transactions.expectNotice('Could not sync transactions.')
    await expect(transactions.footerText).toHaveText(`Showing 1–15 of ${IN_RANGE}`)
    await expect(transactions.syncButton).toBeEnabled()
  })

  test('an unreachable API shows the same error and re-enables the button', async ({ page, transactions }) => {
    await mockRefreshUnreachable(page)
    await transactions.syncButton.click()
    await transactions.expectNotice('Could not sync transactions.')
    await expect(transactions.syncButton).toBeEnabled()
  })

  test('a sync keeps the open panel, tab, filters, sort, page size and selection', async ({ page, transactions }) => {
    await transactions.tab('Needs review').click()
    await transactions.setPageSize(25)
    await transactions.filterBy('Category', 'Dining')
    await transactions.sortBy('Merchant')
    await transactions.bulkSelect(TX.uberEats)
    await transactions.openRow(TX.uberEats)
    await mockRefresh(page)
    await transactions.syncButton.click()
    await transactions.expectNotice('Synced 0 new transactions')
    await expect(transactions.panel).toBeVisible()
    await expect(transactions.tab('Needs review')).toHaveAttribute('aria-selected', 'true')
    await expect(transactions.chip('Category: Dining')).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Rows per page' })).toContainText('25')
    await expect(transactions.sortHeader('Merchant')).toHaveAttribute('aria-sort', 'ascending')
    await expect(transactions.bulkBar).toContainText('1 selected')
    await expect(transactions.loading).toHaveCount(0)
    expect((await apiTransactions()).length).toBe(ALL_ACTIVE)
  })
})
