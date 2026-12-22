/**
 * The figures behind the Reports page. Amounts are whole cents. Every function leaves out deleted
 * transactions and ones dated after `today` (`YYYY-MM-DD`).
 */
import { UNCATEGORIZED_LABEL, shortMonth } from './dashboard'
import { shiftMonth } from './recurring'
import { direction, magnitude, type Category, type Direction, type Transaction } from './transactions'

export const NEUTRAL_COLOR = '#8a7d63'
export const SAVED_COLOR = '#f4b400'
export const FROM_SAVINGS_COLOR = '#9a8a66'
export const HUB_COLOR = '#6f624a'

export type Period = 'month' | 'quarter' | 'year' | 'all'

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'month', label: 'Current month' },
  { value: 'quarter', label: 'Current quarter' },
  { value: 'year', label: 'Current year' },
  { value: 'all', label: 'All time' },
]

/** The first day of the calendar period holding `today`, or null for all time. */
export function periodStart(today: string, period: Period): string | null {
  const year = today.slice(0, 4)
  if (period === 'all') return null
  if (period === 'year') return `${year}-01-01`
  if (period === 'month') return `${today.slice(0, 7)}-01`
  const first = Math.floor((Number(today.slice(5, 7)) - 1) / 3) * 3 + 1
  return `${year}-${String(first).padStart(2, '0')}-01`
}

const cents = (t: Transaction) => Math.round(magnitude(t) * 100)
const sum = (list: Transaction[]) => list.reduce((total, t) => total + cents(t), 0)

/** The transactions of one direction that count, dated `from` (null for any date) through `today`. */
function counted(list: Transaction[], dir: Direction, today: string, from: string | null = null): Transaction[] {
  return list.filter(
    (t) =>
      t.deleted_at === null &&
      direction(t) === dir &&
      t.transaction_date <= today &&
      (from === null || t.transaction_date >= from),
  )
}

export interface CategoryTotal {
  /** Null for transactions with no category. */
  category: string | null
  name: string
  cents: number
  color: string
  /** Fraction of the total, 0 to 1. */
  share: number
}

/** Totals per category, largest first (ties by name). */
function byCategory(list: Transaction[], categories: Category[]): CategoryTotal[] {
  const sums = new Map<string | null, number>()
  for (const t of list) sums.set(t.category, (sums.get(t.category) ?? 0) + cents(t))
  const total = sum(list)
  return [...sums]
    .filter(([, value]) => value > 0)
    .map(([category, value]) => ({
      category,
      name: category ?? UNCATEGORIZED_LABEL,
      cents: value,
      color: categoryColor(category, categories),
      share: value / total,
    }))
    .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name))
}

export function categoryColor(category: string | null, categories: Category[]): string {
  return categories.find((c) => c.name === category)?.color ?? NEUTRAL_COLOR
}

export function categoryTotals(
  list: Transaction[],
  categories: Category[],
  dir: Direction,
  period: Period,
  today: string,
): CategoryTotal[] {
  return byCategory(counted(list, dir, today, periodStart(today, period)), categories)
}

/** "40%", or "<1%" for a share that would round to nothing. */
export function formatShare(share: number): string {
  return share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`
}

export interface MonthTotal {
  /** `YYYY-MM`. */
  month: string
  cents: number
}

export interface CategoryDetail {
  /** The last 12 months, oldest first, the current one included. */
  months: MonthTotal[]
  averageMonth: number
  count: number
  largest: number
  averageTransaction: number
  total: number
  /** Up to 20, newest first. */
  recent: Transaction[]
}

/** The `count` months ending with today's, oldest first. */
function lastMonths(today: string, count: number): string[] {
  const month = today.slice(0, 7)
  return Array.from({ length: count }, (_, i) => shiftMonth(month, i - count + 1))
}

export const RECENT_LIMIT = 20

export function categoryDetail(
  list: Transaction[],
  category: string | null,
  dir: Direction,
  today: string,
): CategoryDetail {
  const mine = counted(list, dir, today).filter((t) => t.category === category)
  const months = lastMonths(today, 12).map((month) => ({
    month,
    cents: sum(mine.filter((t) => t.transaction_date.startsWith(month))),
  }))
  const total = sum(mine)
  return {
    months,
    averageMonth: Math.round(months.reduce((all, m) => all + m.cents, 0) / months.length),
    count: mine.length,
    largest: mine.reduce((max, t) => Math.max(max, cents(t)), 0),
    averageTransaction: mine.length ? Math.round(total / mine.length) : 0,
    total,
    recent: [...mine]
      .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.id - a.id)
      .slice(0, RECENT_LIMIT),
  }
}

/** "Dec 2026" for `2026-12`. */
export const monthAndYear = (month: string) => `${shortMonth(month)} ${month.slice(0, 4)}`

export interface FlowMonth {
  month: string
  income: number
  expense: number
  net: number
}

export function cashFlowMonths(list: Transaction[], today: string, count: number): FlowMonth[] {
  const income = counted(list, 'income', today)
  const expense = counted(list, 'expense', today)
  return lastMonths(today, count).map((month) => {
    const inMonth = (t: Transaction) => t.transaction_date.startsWith(month)
    const i = sum(income.filter(inMonth))
    const e = sum(expense.filter(inMonth))
    return { month, income: i, expense: e, net: i - e }
  })
}

export interface FlowNode {
  name: string
  cents: number
  color: string
  role: 'source' | 'hub' | 'target'
}

export interface FlowLink {
  source: number
  target: number
  value: number
  /** The income or expense category at the outer end. */
  name: string
  color: string
  share: number
}

/**
 * Income categories into an "Income" node and out to expense categories, over the last `count`
 * months. A surplus flows to "Saved" and a shortfall comes "From savings". Null with nothing to show.
 */
export function sankeyData(
  list: Transaction[],
  categories: Category[],
  today: string,
  count: number,
): { nodes: FlowNode[]; links: FlowLink[] } | null {
  const from = `${lastMonths(today, count)[0]}-01`
  const incomeList = counted(list, 'income', today, from)
  const expenseList = counted(list, 'expense', today, from)
  const income = sum(incomeList)
  const expense = sum(expenseList)
  const total = Math.max(income, expense)
  if (total === 0) return null

  const sources = byCategory(incomeList, categories)
  const targets = byCategory(expenseList, categories)
  if (expense > income) {
    sources.push({ category: null, name: 'From savings', cents: expense - income, color: FROM_SAVINGS_COLOR, share: 0 })
  }
  if (income > expense) {
    targets.push({ category: null, name: 'Saved', cents: income - expense, color: SAVED_COLOR, share: 0 })
  }

  const node = (role: FlowNode['role']) => (c: CategoryTotal): FlowNode => ({
    name: c.name,
    cents: c.cents,
    color: c.color,
    role,
  })
  const hub = sources.length
  const nodes: FlowNode[] = [
    ...sources.map(node('source')),
    { name: 'Income', cents: income, color: HUB_COLOR, role: 'hub' },
    ...targets.map(node('target')),
  ]
  const link = (source: number, target: number, c: CategoryTotal): FlowLink => ({
    source,
    target,
    value: c.cents / 100,
    name: c.name,
    color: c.color,
    share: c.cents / total,
  })
  return {
    nodes,
    links: [
      ...sources.map((c, i) => link(i, hub, c)),
      ...targets.map((c, i) => link(hub, hub + 1 + i, c)),
    ],
  }
}

// ---------------------------------------------------------------- tile labels

/** White or black, whichever contrasts better with a `#rrggbb` background (always at least 4.5:1). */
export function inkOn(color: string): '#ffffff' | '#000000' {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5 ? '#ffffff' : '#000000'
}

/** Which labels fit in a tile of this pixel size: about 7.5px a character for the name, 7 for the amount. */
export function tileLabels(width: number, height: number, name: string, amount: string) {
  const showName = width >= name.length * 7.5 + 18 && height >= 28
  return { showName, showAmount: showName && width >= amount.length * 7 + 18 && height >= 46 }
}
