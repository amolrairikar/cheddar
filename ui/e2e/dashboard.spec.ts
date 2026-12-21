import { apiTransactions, expect, test } from './fixtures'

test.describe('dashboard', () => {
  test.use({ seed: { recurring: true } })

  test('shows the five cards, with the reserved slot empty', async ({ page, dashboard }) => {
    await dashboard.goto()
    await expect(dashboard.heading).toBeVisible()
    for (const name of [
      'Monthly spending',
      'This month vs. last month',
      'Transactions to review',
      'Top spending categories',
      'Cash flow',
    ] as const) {
      await expect(dashboard.card(name)).toBeVisible()
    }
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(5)
    // Expected income is the recurring paychecks for December: Dec 11 and Dec 25.
    await expect(dashboard.card('Monthly spending')).toContainText('expected this month')
    await expect(dashboard.card('Monthly spending').getByText('Expected income $6,400')).toBeVisible()
  })

  test('hovering a day shows the spend, pace and difference', async ({ dashboard }) => {
    await dashboard.goto()
    await dashboard.hoverDay('Monthly spending', 19)
    const tip = dashboard.tooltip('Monthly spending')
    await expect(tip).toContainText('Dec 19')
    await expect(tip).toContainText('Spent $')
    await expect(tip).toContainText('Pace $3,923')
    await expect(tip).toContainText(/(over|under) pace/)
    await dashboard.hoverDay('This month vs. last month', 10)
    await expect(dashboard.tooltip('This month vs. last month')).toContainText('Dec 10: $')
    await dashboard.hoverBar('Cash flow', 11, 19)
    await expect(dashboard.tooltip('Cash flow')).toContainText('Income +$3,200')
  })

  test('View all opens Needs review across all time with the same count', async ({ dashboard, transactions }) => {
    await dashboard.goto()
    const count = await dashboard.unreviewedCount()
    expect(count).toBeGreaterThan(5)
    await expect(dashboard.reviewRows()).toHaveCount(5)
    await dashboard.viewAll.click()
    await expect(transactions.heading).toBeVisible()
    await expect(transactions.tab('Needs review')).toHaveAttribute('aria-selected', 'true')
    await expect(transactions.dateButton).toContainText('All time')
    expect(await transactions.count('Needs review')).toBe(count)
  })

  test('a row opens the edit panel in place and marking it reviewed updates the card', async ({ page, dashboard }) => {
    await dashboard.goto()
    const before = await dashboard.unreviewedCount()
    const first = dashboard.reviewRows().first()
    const merchant = (await first.getByRole('button').innerText()).split('\n')[0]
    await first.getByRole('button').click()
    await expect(dashboard.dialog).toBeVisible()
    await expect(page).toHaveURL(/#dashboard$/)
    await dashboard.dialog.getByRole('button', { name: 'Mark reviewed' }).click()
    await expect(dashboard.dialog).toBeHidden()
    await expect.poll(() => dashboard.unreviewedCount()).toBe(before - 1)
    await expect(dashboard.reviewRows()).toHaveCount(5)
    const saved = (await apiTransactions()).filter((t) => t.merchant === merchant)
    expect(saved.some((t) => t.reviewed)).toBe(true)
  })

  test('Escape closes the panel', async ({ page, dashboard }) => {
    await dashboard.goto()
    await dashboard.reviewRows().first().getByRole('button').click()
    await expect(dashboard.dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dashboard.dialog).toBeHidden()
  })

  test.describe('narrow screen', () => {
    test.use({ viewport: { width: 420, height: 900 } })

    test('stacks the cards in one column in order', async ({ dashboard }) => {
      await dashboard.goto()
      const tops = await Promise.all(
        (['Monthly spending', 'This month vs. last month', 'Transactions to review'] as const).map(async (name) => {
          const box = await dashboard.card(name).boundingBox()
          return { left: box!.x, top: box!.y }
        }),
      )
      expect(new Set(tops.map((t) => Math.round(t.left))).size).toBe(1)
      expect(tops[0].top).toBeLessThan(tops[1].top)
      expect(tops[1].top).toBeLessThan(tops[2].top)
    })
  })
})

test.describe('dashboard without recurring income', () => {
  test('omits the pace when no income is expected', async ({ dashboard }) => {
    await dashboard.goto()
    await expect(dashboard.card('Monthly spending')).toContainText('spent, no income expected this month')
  })
})
