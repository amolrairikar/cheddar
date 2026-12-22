import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

/** Locators and actions for the Reports page, built on accessible names. */
export class ReportsPage {
  readonly heading: Locator
  readonly drawer: Locator
  readonly flows: Locator

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Reports', level: 1 })
    this.drawer = page.getByRole('dialog')
    this.flows = page.getByRole('region', { name: 'Where the money went' })
  }

  async goto() {
    await this.page.goto('/#reports')
    await expect(this.tab('Spending')).toBeVisible()
  }

  tab(name: 'Income' | 'Spending' | 'Cash Flow'): Locator {
    return this.page.getByRole('tab', { name })
  }

  /** The treemap tile of a category, named "<category>, <amount>, <share>". */
  tile(category: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${category}, \\$`) })
  }

  recent(merchant: string): Locator {
    return this.drawer.getByRole('list', { name: 'Recent transactions' }).getByRole('button', { name: merchant })
  }

  back(category: string): Locator {
    return this.drawer.getByRole('button', { name: `Back to ${category}` })
  }

  async choose(dropdown: 'Period' | 'Months', option: string) {
    await this.page.getByRole('combobox', { name: dropdown }).click()
    await this.page.getByRole('option', { name: option }).click()
  }
}
