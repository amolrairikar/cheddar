import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

export class InvestmentsPage {
  readonly growth: Locator
  readonly positions: Locator
  readonly rangeGroup: Locator
  readonly chart: Locator
  readonly saveButton: Locator
  readonly cancelButton: Locator
  readonly notice: Locator

  constructor(readonly page: Page) {
    this.growth = page.getByRole('region', { name: 'Portfolio growth' })
    this.positions = page.getByRole('region', { name: 'Current positions' })
    this.rangeGroup = page.getByRole('group', { name: 'Time range' })
    this.chart = this.growth.getByRole('img')
    this.saveButton = page.getByRole('button', { name: 'Save' })
    this.cancelButton = page.getByRole('button', { name: 'Cancel' })
    this.notice = page.locator('[data-sonner-toast]')
  }

  async goto() {
    await this.page.goto('/#investments')
    await expect(this.growth).toBeVisible()
  }

  range(name: '3M' | '6M' | 'YTD' | '1Y' | 'All'): Locator {
    return this.rangeGroup.getByRole('button', { name, exact: true })
  }

  expander(account: string): Locator {
    return this.page.getByRole('button', { name: `${account} holdings` })
  }

  /** The pencil button of an account row, whether or not it has a friendly name. */
  editButton(account: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^(Rename ${account}|Add a friendly name to ${account})`) })
  }

  nameInput(account: string): Locator {
    return this.page.getByLabel(`Friendly name for ${account}`)
  }

  /** The account row text, such as `Fidelity Roth IRA 2222 (Roth IRA)`. */
  friendlyName(name: string): Locator {
    return this.positions.getByText(`(${name})`)
  }

  /** Open the editor, type `name` and press Enter. */
  async rename(account: string, name: string) {
    await this.editButton(account).click()
    await this.nameInput(account).fill(name)
    await this.nameInput(account).press('Enter')
  }

  /** The tickers listed under all accounts, in page order. */
  tickers(): Promise<string[]> {
    return this.positions.getByRole('row').locator('td.font-bold').allInnerTexts()
  }

  /** The row of one holding. */
  holding(ticker: string): Locator {
    return this.positions.getByRole('row').filter({ hasText: ticker })
  }

  chartPoint(): Promise<NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>> {
    return this.chart.boundingBox().then((box) => box!)
  }

  get tooltip(): Locator {
    return this.page.locator('.recharts-tooltip-wrapper')
  }
}
