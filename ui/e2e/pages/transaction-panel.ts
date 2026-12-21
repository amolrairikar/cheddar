import type { Locator } from '@playwright/test'

export interface NewTransactionInput {
  merchant: string
  amount: string
  date?: string
  type?: 'Expense' | 'Income'
  account?: string
  category?: string
  notes?: string
}

/** The transaction detail panel, in edit or add mode. Text fields save on blur or Enter. */
export class TransactionPanel {
  readonly merchant: Locator
  readonly amount: Locator
  readonly date: Locator
  readonly notes: Locator
  readonly account: Locator
  readonly tagInput: Locator
  readonly tagSuggestions: Locator
  readonly typeToggle: Locator
  readonly categories: Locator
  readonly errors: Locator
  readonly closeButton: Locator
  readonly restoreOriginal: Locator
  readonly markReviewedButton: Locator
  readonly deleteButton: Locator
  readonly submitButton: Locator
  readonly cancelButton: Locator
  readonly source: Locator

  constructor(readonly root: Locator) {
    this.merchant = root.getByLabel('Merchant')
    this.amount = root.getByLabel('Amount')
    this.date = root.getByLabel('Date')
    this.notes = root.getByLabel('Notes')
    this.account = root.getByLabel('Account')
    this.tagInput = root.getByLabel('Add a tag')
    this.tagSuggestions = root.getByRole('group', { name: 'Tag suggestions' })
    this.typeToggle = root.getByRole('group', { name: 'Type' })
    this.categories = root.getByRole('group', { name: 'Category' })
    this.errors = root.getByRole('alert')
    this.closeButton = root.getByRole('button', { name: 'Close panel' })
    this.restoreOriginal = root.getByRole('button', { name: 'Restore original' })
    this.markReviewedButton = root.getByRole('button', { name: 'Mark reviewed' })
    this.deleteButton = root.getByRole('button', { name: 'Delete' })
    this.submitButton = root.getByRole('button', { name: 'Add transaction' })
    this.cancelButton = root.getByRole('button', { name: 'Cancel' })
    // The Source section's values (account, original merchant, original amount).
    this.source = root.getByRole('definition')
  }

  error(text: string | RegExp): Locator {
    return this.errors.filter({ hasText: text })
  }

  async editMerchant(value: string) {
    await this.merchant.fill(value)
    await this.merchant.press('Enter')
  }

  async editAmount(value: string) {
    await this.amount.fill(value)
    await this.amount.press('Enter')
  }

  async editDate(value: string) {
    await this.date.fill(value)
    await this.date.press('Enter')
  }

  async editNotes(value: string) {
    await this.notes.fill(value)
    await this.notes.blur()
  }

  typeButton(type: 'Expense' | 'Income'): Locator {
    return this.typeToggle.getByRole('button', { name: type })
  }

  category(name: string): Locator {
    return this.categories.getByRole('button', { name, exact: true })
  }

  async newCategory(name: string) {
    await this.root.getByRole('button', { name: 'New', exact: true }).click()
    const field = this.root.getByLabel('New category name')
    await field.fill(name)
    await field.press('Enter')
  }

  tag(name: string): Locator {
    return this.root.getByRole('button', { name: `Remove tag ${name}` })
  }

  /** Type a tag and press Enter (a trailing comma also adds it). */
  async addTag(name: string) {
    await this.tagInput.fill(name)
    await this.tagInput.press('Enter')
  }

  /** Fill the add form without submitting it. */
  async fillNew(input: NewTransactionInput) {
    await this.merchant.fill(input.merchant)
    await this.amount.fill(input.amount)
    if (input.date) await this.date.fill(input.date)
    if (input.type) await this.typeButton(input.type).click()
    if (input.account) await this.account.fill(input.account)
    if (input.category) await this.category(input.category).click()
    if (input.notes) await this.notes.fill(input.notes)
  }

  async submitNew(input?: NewTransactionInput) {
    if (input) await this.fillNew(input)
    await this.submitButton.click()
  }
}

/** The split view of the detail panel: a summary and a card per part. */
export class SplitPanel {
  readonly summary: Locator
  readonly status: Locator
  readonly splitEvenly: Locator
  readonly addPart: Locator
  readonly submitButton: Locator
  readonly cancelButton: Locator
  readonly closeButton: Locator

  constructor(readonly root: Locator) {
    this.summary = root.getByRole('progressbar', { name: 'Assigned' })
    this.status = root.getByRole('status')
    this.splitEvenly = root.getByRole('button', { name: 'Split evenly' })
    this.addPart = root.getByRole('button', { name: 'Add part' })
    this.submitButton = root.getByRole('button', { name: /^Split into \d+ transactions$/ })
    this.cancelButton = root.getByRole('button', { name: 'Cancel', exact: true })
    this.closeButton = root.getByRole('button', { name: 'Cancel split' })
  }

  part(n: number): Locator {
    return this.root.getByRole('group', { name: `Part ${n}`, exact: true })
  }

  merchant(n: number): Locator {
    return this.part(n).getByLabel('Merchant')
  }

  amount(n: number): Locator {
    return this.part(n).getByLabel('Amount')
  }

  category(n: number, name: string): Locator {
    return this.part(n).getByRole('group', { name: 'Category' }).getByRole('button', { name, exact: true })
  }

  removeButton(n: number): Locator {
    return this.root.getByRole('button', { name: `Remove part ${n}` })
  }

  async addTag(n: number, name: string) {
    const input = this.part(n).getByLabel('Add a tag')
    await input.fill(name)
    await input.press('Enter')
  }
}
