import { execFileSync } from 'node:child_process'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import { API_URL, IN_RANGE } from './data'
import { CategoriesPage } from './pages/categories'
import { DashboardPage } from './pages/dashboard'
import { InvestmentsPage } from './pages/investments'
import { ReportsPage } from './pages/reports'
import { Sidebar } from './pages/sidebar'
import { TransactionsPage } from './pages/transactions'

export { API_URL as API, IN_RANGE }
const DB_FILE = path.resolve(import.meta.dirname, '.tmp/cheddar.db')
const SEED = path.resolve(import.meta.dirname, 'seed.py')
const ROOT = path.resolve(import.meta.dirname, '../..')

/** The day the browser clock is pinned to; the seed data is relative to it. */
export const NOW = new Date('2026-12-19T12:00:00Z')

export interface SeedOptions {
  extra?: number
  positions?: boolean
  transactions?: boolean
  /** Add Netflix history without a rule, and three recurring transactions. */
  recurring?: boolean
}

/** Replace the throwaway database with freshly seeded data. */
export function resetDb({ extra = 0, positions = true, transactions = true, recurring = false }: SeedOptions = {}) {
  const args = ['run', '--project', ROOT, 'python', SEED, DB_FILE]
  if (extra) args.push('--extra', String(extra))
  if (!positions) args.push('--no-positions')
  if (!transactions) args.push('--no-transactions')
  if (recurring) args.push('--recurring')
  execFileSync('uv', args, { stdio: 'pipe' })
}

export const test = base.extend<{
  seed: SeedOptions | undefined
  transactions: TransactionsPage
  categories: CategoriesPage
  dashboard: DashboardPage
  investments: InvestmentsPage
  reports: ReportsPage
  sidebar: Sidebar
}>({
  seed: [undefined, { option: true }],
  page: async ({ page, seed }, use) => {
    resetDb(seed)
    await page.clock.setFixedTime(NOW)
    await use(page)
  },
  transactions: async ({ page }, use) => use(new TransactionsPage(page)),
  categories: async ({ page }, use) => use(new CategoriesPage(page)),
  dashboard: async ({ page }, use) => use(new DashboardPage(page)),
  investments: async ({ page }, use) => use(new InvestmentsPage(page)),
  reports: async ({ page }, use) => use(new ReportsPage(page)),
  sidebar: async ({ page }, use) => use(new Sidebar(page)),
})

export { expect }

/** All transactions the API holds, including their edits. */
export async function apiTransactions(): Promise<Record<string, any>[]> {
  const response = await fetch(`${API_URL}/transactions`)
  return (await response.json()).transactions
}

/** What the API holds for the default range (Nov 20 - Dec 19, 2026), optionally narrowed. */
export async function inDefaultRange(
  keep: (t: Record<string, any>) => boolean = () => true,
): Promise<Record<string, any>[]> {
  const all = await apiTransactions()
  return all.filter((t) => t.transaction_date >= '2026-11-20' && t.transaction_date <= '2026-12-19' && keep(t))
}

export async function apiTransaction(merchant: string): Promise<Record<string, any>> {
  const found = (await apiTransactions()).find((t) => t.merchant === merchant)
  if (!found) throw new Error(`no transaction ${merchant}`)
  return found
}

/** The categories the API holds. */
export async function apiCategories(): Promise<{ name: string; color: string | null; group: string; transaction_count: number }[]> {
  return (await (await fetch(`${API_URL}/categories`)).json()).categories
}

/** Run axe with the contrast and accessible-name rules the specs call for. */
export function axe(page: Page) {
  const rules = ['color-contrast', 'button-name', 'link-name', 'label', 'aria-valid-attr-value', 'aria-required-attr']
  return new AxeBuilder({ page }).withRules(rules).analyze()
}
