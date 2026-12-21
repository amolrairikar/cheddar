import type { Locator, Page } from '@playwright/test'

/** Locators and actions for the Settings Categories page, built on accessible names. */
export class CategoriesPage {
  readonly heading: Locator
  readonly editor: Locator
  readonly nameField: Locator
  readonly hexField: Locator
  readonly save: Locator
  readonly cancel: Locator
  readonly close: Locator
  readonly deleteButton: Locator
  readonly yesDelete: Locator
  readonly keepIt: Locator

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Categories', level: 1 })
    this.editor = page.getByRole('complementary', { name: 'Category editor' })
    this.nameField = this.editor.getByLabel('Name')
    this.hexField = this.editor.getByLabel('Custom')
    this.save = this.editor.getByRole('button', { name: /^(Add category|Save changes)$/ })
    this.cancel = this.editor.getByRole('button', { name: 'Cancel' })
    this.close = this.editor.getByRole('button', { name: 'Close editor' })
    this.deleteButton = this.editor.getByRole('button', { name: 'Delete category' })
    this.yesDelete = this.editor.getByRole('button', { name: 'Yes, delete' })
    this.keepIt = this.editor.getByRole('button', { name: 'Keep it' })
  }

  async goto() {
    await this.page.goto('/#settings/categories')
    await this.heading.waitFor()
  }

  section(group: 'Income' | 'Expenses'): Locator {
    return this.page.getByRole('region', { name: group })
  }

  /** The row button for a category (its name is part of the accessible name). */
  row(name: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\d+ transactions?$`) })
  }

  addRow(group: 'Income' | 'Expenses'): Locator {
    return this.page.getByRole('button', { name: `Add category to ${group}` })
  }

  swatch(hex: string): Locator {
    return this.editor.getByRole('button', { name: `Color ${hex}` })
  }

  async open(name: string) {
    await this.row(name).click()
    await this.editor.waitFor()
  }
}
