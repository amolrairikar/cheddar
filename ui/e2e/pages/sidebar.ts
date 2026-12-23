import type { Locator, Page } from '@playwright/test'

export class Sidebar {
  readonly nav: Locator
  readonly settings: Locator
  readonly toggle: Locator
  readonly wordmark: Locator

  constructor(readonly page: Page) {
    this.nav = page.getByRole('list', { name: 'Main' })
    this.settings = page.getByRole('list', { name: 'Settings' })
    this.toggle = page.getByRole('button', { name: 'Toggle Sidebar' }).first()
    this.wordmark = page.getByText('cheddar', { exact: true })
  }

  link(name: 'Dashboard' | 'Transactions' | 'Investments' | 'Recurring' | 'Reports'): Locator {
    return this.nav.getByRole('link', { name })
  }

  /** The entries under the Settings heading. */
  settingsLink(name: 'Categories' | 'Rules' | 'Account'): Locator {
    return this.settings.getByRole('link', { name })
  }
}
