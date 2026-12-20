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
