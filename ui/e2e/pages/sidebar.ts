import type { Locator, Page } from '@playwright/test'

export class Sidebar {
  readonly nav: Locator
  readonly toggle: Locator
  readonly wordmark: Locator

  constructor(readonly page: Page) {
    this.nav = page.getByRole('list', { name: 'Main' })
    this.toggle = page.getByRole('button', { name: 'Toggle Sidebar' }).first()
    this.wordmark = page.getByText('cheddar', { exact: true })
  }

  link(name: 'Dashboard' | 'Transactions' | 'Investments'): Locator {
    return this.nav.getByRole('link', { name })
  }
}
