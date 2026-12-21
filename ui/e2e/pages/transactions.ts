import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'
import { SplitPanel, TransactionPanel } from './transaction-panel'

type Tab = 'Needs review' | 'Reviewed' | 'All'
type FilterLabel = 'Category' | 'Account' | 'Tag' | 'Type'
type SortHeader = 'Merchant' | 'Date' | 'Amount'

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Locators and actions for the Transactions page, built on accessible names. */
export class TransactionsPage {
  readonly heading: Locator
  readonly syncButton: Locator
  readonly addButton: Locator
  readonly search: Locator
  readonly dateButton: Locator
  readonly datePresets: Locator
  readonly chips: Locator
  readonly tabs: Locator
  readonly footerText: Locator
  readonly bulkBar: Locator
  readonly panel: Locator
  readonly form: TransactionPanel
  readonly splitRegion: Locator
  readonly split: SplitPanel
  readonly splitButton: Locator
  readonly selectAll: Locator
  readonly notice: Locator
  readonly loading: Locator
  readonly dayHeadings: Locator
  readonly nextPage: Locator
  readonly previousPage: Locator

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Transactions', level: 1 })
    this.syncButton = page.getByRole('button', { name: /^(Sync Transactions|Syncing…)$/ })
    this.addButton = page.getByRole('button', { name: 'Add transaction' }).first()
    this.search = page.getByLabel('Search transactions')
    this.dateButton = page.getByRole('button', { name: /^Date range:/ })
    this.datePresets = page.getByRole('list', { name: 'Date range presets' })
    this.chips = page.getByRole('group', { name: 'Active filters' })
    this.tabs = page.getByRole('tablist', { name: 'Review status' })
    this.footerText = page.getByRole('navigation', { name: 'Pagination' }).locator('p')
    this.bulkBar = page.getByRole('region', { name: 'Bulk actions' })
    this.panel = page.getByRole('region', { name: /^(Transaction details|Add transaction)$/ })
    this.form = new TransactionPanel(this.panel)
    this.splitRegion = page.getByRole('region', { name: 'Split transaction' })
    this.split = new SplitPanel(this.splitRegion)
    this.splitButton = this.panel.getByRole('button', { name: 'Split transaction' })
    this.selectAll = page.getByLabel('Select all on this page')
    // Sonner renders notices as [data-sonner-toast] elements.
    this.notice = page.locator('[data-sonner-toast]')
    this.loading = page.getByLabel('Loading transactions')
    this.dayHeadings = page.locator('tr:not([data-row-id]) td[colspan]')
    this.nextPage = page.getByRole('button', { name: 'Next' })
    this.previousPage = page.getByRole('button', { name: 'Previous' })
  }

  // ---------------------------------------------------------------- navigation

  async goto() {
    await this.page.goto('/#transactions')
    await expect(this.heading).toBeVisible()
    await expect(this.loading).toHaveCount(0)
  }

  // ---------------------------------------------------------------- rows

  /** Data rows (not day headings). */
  get rows(): Locator {
    return this.page.locator('tr[data-row-id]')
  }

  row(merchant: string): Locator {
    return this.rows.filter({ has: this.page.getByText(merchant, { exact: true }) }).first()
  }

  /** A row looked up by any text it contains, such as the original merchant. */
  rowContaining(text: string | RegExp): Locator {
    return this.rows.filter({ hasText: text }).first()
  }

  /** The merchant text of each listed row, in order. */
  async merchants(): Promise<string[]> {
    return this.rows.getByTestId('merchant').allInnerTexts()
  }

  /** The signed amount cell of a row, e.g. "−$54.20". */
  amountCell(merchant: string): Locator {
    return this.row(merchant).getByRole('cell').last()
  }

  /** The "Review" badge shown on rows that need review. */
  reviewBadge(merchant: string): Locator {
    return this.row(merchant).getByText('Review', { exact: true })
  }

  notesIcon(merchant: string): Locator {
    return this.row(merchant).getByRole('img', { name: 'Has notes' })
  }

  reviewDot(merchant: string): Locator {
    return this.page.getByRole('button', {
      name: new RegExp(`^Mark ${escapeRegExp(merchant)} as (reviewed|needing review)$`),
    })
  }

  rowCheckbox(merchant: string): Locator {
    return this.page.getByRole('checkbox', { name: `Select ${merchant}`, exact: true })
  }

  async openRow(merchant: string) {
    await this.row(merchant).click({ position: { x: 150, y: 10 } })
    await expect(this.panel).toBeVisible()
  }

  async toggleReview(merchant: string) {
    await this.reviewDot(merchant).click()
  }

  // ---------------------------------------------------------------- tabs and counts

  tab(name: Tab): Locator {
    return this.tabs.getByRole('tab', { name: new RegExp(`^${name}`) })
  }

  /** The count shown on a tab. */
  async count(name: Tab): Promise<number> {
    return Number((await this.tab(name).innerText()).replace(/\D+/g, ''))
  }

  // ---------------------------------------------------------------- search, filters, chips

  /** Choose `option` in the Category, Account, Tag or Type filter. */
  async filterBy(label: FilterLabel, option: string) {
    await this.openSelect(label)
    await this.page.getByRole('option', { name: option, exact: true }).click()
  }

  async openSelect(name: string) {
    await this.page.getByRole('combobox', { name }).click()
  }

  option(name: string): Locator {
    return this.page.getByRole('option', { name, exact: true })
  }

  chip(label: string): Locator {
    return this.chips.getByText(label, { exact: true })
  }

  removeChip(label: string): Promise<void> {
    return this.chips.getByRole('button', { name: `Remove filter ${label}` }).click()
  }

  clearAll(): Promise<void> {
    return this.chips.getByRole('button', { name: 'Clear all' }).click()
  }

  // ---------------------------------------------------------------- date range

  async openDatePopover() {
    await this.dateButton.click()
    await expect(this.datePresets).toBeVisible()
  }

  async preset(name: string) {
    await this.openDatePopover()
    await this.page.getByRole('button', { name }).click()
  }

  /** A day button in the open calendar (it opens on the month the range ends in: December 2026). */
  calendarDay(month: string, day: number): Locator {
    return this.page.getByRole('button', { name: new RegExp(`${month} ${day}(st|nd|rd|th), 2026`) })
  }

  /** Pick a custom range in the open calendar by clicking `first` then `second` (either order). */
  async pickDecemberRange(first: number, second: number) {
    await this.calendarDay('December', first).click()
    await this.calendarDay('December', second).click()
  }

  // ---------------------------------------------------------------- sort and paging

  sortHeader(header: SortHeader): Locator {
    return this.page.getByRole('columnheader', { name: new RegExp(header) })
  }

  async sortBy(header: SortHeader) {
    await this.sortHeader(header).getByRole('button').click()
  }

  async setPageSize(n: 10 | 15 | 25 | 50) {
    await this.openSelect('Rows per page')
    await this.page.getByRole('option', { name: String(n), exact: true }).click()
  }

  pageButton(n: number): Locator {
    return this.page.getByRole('button', { name: `Page ${n}`, exact: true })
  }

  // ---------------------------------------------------------------- bulk actions

  /** Tick the checkbox of each merchant's row. */
  async bulkSelect(...merchants: string[]) {
    for (const m of merchants) await this.rowCheckbox(m).check()
  }

  bulkButton(name: 'Mark reviewed' | 'Delete' | 'Cancel'): Locator {
    return this.bulkBar.getByRole('button', { name })
  }

  async bulkSetCategory(category: string) {
    await this.openSelect('Set category')
    await this.option(category).click()
  }

  async bulkAddTag(tag: string) {
    await this.bulkBar.getByLabel('Tag to add').fill(tag)
    await this.bulkBar.getByRole('button', { name: 'Add', exact: true }).click()
  }

  // ---------------------------------------------------------------- notices

  /** Assert a notice (toast) with this text is showing. */
  async expectNotice(text: string | RegExp) {
    await expect(this.notice.filter({ hasText: text }).first()).toBeVisible()
  }

  get undoButton(): Locator {
    return this.page.getByRole('button', { name: 'Undo' })
  }

  /** Review every transaction that needs it, page by page, using the bulk bar. */
  async reviewEverything() {
    await this.tab('Needs review').click()
    while ((await this.count('Needs review')) > 0) {
      await this.selectAll.check()
      await this.bulkButton('Mark reviewed').click()
      await expect(this.bulkBar).toHaveCount(0)
    }
  }
}
