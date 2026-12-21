import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

type Card = 'Monthly spending' | 'This month vs. last month' | 'Transactions to review' | 'Top spending categories' | 'Cash flow'

/** Locators and actions for the Dashboard page, built on accessible names. */
export class DashboardPage {
  readonly heading: Locator
  readonly loading: Locator
  readonly viewAll: Locator
  readonly dialog: Locator

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Dashboard', level: 1 })
    this.loading = page.getByLabel('Loading dashboard')
    this.viewAll = page.getByRole('link', { name: /View all/ })
    this.dialog = page.getByRole('dialog')
  }

  async goto() {
    await this.page.goto('/#dashboard')
    await expect(this.card('Monthly spending')).toBeVisible()
  }

  card(name: Card): Locator {
    return this.page.getByRole('region', { name })
  }

  /** Move the pointer to a fraction (0 to 1) of the way across a chart's plot area. */
  async hoverAcross(name: Card, fraction: number) {
    const grid = this.card(name).locator('.recharts-cartesian-grid').first()
    await grid.scrollIntoViewIfNeeded()
    const plot = await grid.boundingBox()
    if (!plot) throw new Error(`no chart in ${name}`)
    await this.page.mouse.move(plot.x + fraction * plot.width, plot.y + plot.height / 2)
  }

  /** Hover a day (1 based) of a line chart whose axis runs from day 1 to `days`. */
  hoverDay(name: Card, day: number, days = 31) {
    return this.hoverAcross(name, (day - 1) / (days - 1))
  }

  /** Hover the bar for a day (1 based) when the chart has one bar for each of `count` days. */
  hoverBar(name: Card, day: number, count: number) {
    return this.hoverAcross(name, (day - 0.5) / count)
  }

  tooltip(name: Card): Locator {
    return this.card(name).getByRole('tooltip')
  }

  reviewRows(): Locator {
    return this.card('Transactions to review').getByRole('listitem')
  }

  /** The number in "N not yet reviewed". */
  async unreviewedCount(): Promise<number> {
    const text = await this.card('Transactions to review').getByText(/not yet reviewed$/).innerText()
    return Number(text.replace(/\D+/g, ''))
  }
}
