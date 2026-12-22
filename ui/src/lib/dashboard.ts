import { shiftMonth } from './recurring'
import { direction, netCents, type Transaction } from './transactions'

/** Spend more than this multiple of the pace is "over pace"; up to it is "near pace". */
export const OVER_PACE_RATIO = 1.1
export const UNCATEGORIZED_LABEL = 'Uncategorized'

export type PaceStatus = 'ok' | 'warn' | 'over'

/** Days in a `YYYY-MM` month. */
export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export interface MonthWindow {
  /** The current month, `YYYY-MM`. */
  month: string
  prevMonth: string
  days: number
  prevDays: number
  /** Today's day of the month. */
  day: number
}

/** The months the Dashboard looks at, from today's date (`YYYY-MM-DD`). */
export function monthWindow(today: string): MonthWindow {
  const month = today.slice(0, 7)
  const prevMonth = shiftMonth(month, -1)
  return { month, prevMonth, days: daysInMonth(month), prevDays: daysInMonth(prevMonth), day: Number(today.slice(8, 10)) }
}

const active = (t: Transaction) => t.deleted_at === null

/** Whole cents of the transactions of one direction on each day of `month` (index 1 to `throughDay`). */
function dailyCents(list: Transaction[], month: string, throughDay: number, dir: 'income' | 'expense'): number[] {
  const totals = new Array<number>(throughDay + 1).fill(0)
  for (const t of list) {
    if (!active(t) || t.transaction_date.slice(0, 7) !== month || direction(t) !== dir) continue
    const day = Number(t.transaction_date.slice(8, 10))
    if (day >= 1 && day <= throughDay) totals[day] += netCents(t)
  }
  return totals
}

/** Cumulative expense spend in dollars: index `d` is the spend on days 1 to `d`; index 0 is 0. */
export function cumulativeSpend(list: Transaction[], month: string, throughDay: number): number[] {
  const daily = dailyCents(list, month, throughDay, 'expense')
  let run = 0
  return daily.map((cents, d) => (d === 0 ? 0 : (run += cents) / 100))
}

/** The straight-line pace in dollars: index `d` is the expected income times `d` over the days in the month. */
export function pacePoints(expectedIn: number, days: number): number[] {
  return Array.from({ length: days + 1 }, (_, d) => (expectedIn * d) / days)
}

/** ok at or below the pace, warn up to 10% above it, over beyond that. */
export function paceStatus(spend: number, pace: number): PaceStatus {
  const eps = 1e-9
  if (spend <= pace + eps) return 'ok'
  return spend <= pace * OVER_PACE_RATIO + eps ? 'warn' : 'over'
}

/** The words for a spend against its pace: "$50 over pace" or "$50 under pace". */
export function paceDelta(spend: number, pace: number, format: (n: number) => string): string {
  const diff = Math.round((spend - pace) * 100) / 100
  return diff > 0 ? `${format(diff)} over pace` : `${format(-diff)} under pace`
}

export interface Segment {
  /** Day and cumulative spend at each end of the segment. */
  from: { day: number; spend: number }
  to: { day: number; spend: number }
  /** The status of the day the segment ends on. */
  status: PaceStatus
}

/** The spend line as one segment per day, each colored by the status of the day it ends on. */
export function segments(spend: number[], pace: number[], throughDay: number): Segment[] {
  const out: Segment[] = []
  for (let d = 2; d <= throughDay; d++) {
    out.push({
      from: { day: d - 1, spend: spend[d - 1] },
      to: { day: d, spend: spend[d] },
      status: paceStatus(spend[d], pace[d]),
    })
  }
  return out
}

/** The previous month's spend through the same day of the month, or through its last day if it is shorter. */
export function compareAt(prev: number[], day: number, prevDays: number): { day: number; spend: number } {
  const d = Math.min(day, prevDays)
  return { day: d, spend: prev[d] }
}

export interface CompareRow {
  day: number
  /** Null after today. */
  cur: number | null
  /** Null when the previous month has no such day. */
  prev: number | null
}

/** Both months' cumulative spend for every day of the current month's axis. */
export function compareRows(cur: number[], prev: number[], todayDay: number, days: number, prevDays: number): CompareRow[] {
  return Array.from({ length: days }, (_, i) => {
    const day = i + 1
    return { day, cur: day <= todayDay ? cur[day] : null, prev: day <= prevDays ? prev[day] : null }
  })
}

export interface CategorySpend {
  name: string
  amount: number
  /** Fraction of the month's spend, 0 to 1. */
  share: number
}

/** The `n` categories with the most expense spend, largest first (ties by name), and the month's total. */
export function topCategories(
  list: Transaction[],
  month: string,
  throughDay: number,
  n: number,
): { total: number; rows: CategorySpend[] } {
  const sums = new Map<string, number>()
  let total = 0
  for (const t of list) {
    if (!active(t) || t.transaction_date.slice(0, 7) !== month || direction(t) !== 'expense') continue
    const day = Number(t.transaction_date.slice(8, 10))
    if (day < 1 || day > throughDay) continue
    const cents = netCents(t)
    const name = t.category ?? UNCATEGORIZED_LABEL
    sums.set(name, (sums.get(name) ?? 0) + cents)
    total += cents
  }
  // A category refunded as much as it spent, or more, has no bar; shares are of the bars' categories.
  const positive = [...sums.entries()].filter(([, cents]) => cents > 0)
  const shared = positive.reduce((sum, [, cents]) => sum + cents, 0)
  const rows = positive
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([name, cents]) => ({ name, amount: cents / 100, share: cents / shared }))
  return { total: total / 100, rows }
}

/** The `n` most recent unreviewed active transactions (by date, then id) and how many there are in all. */
export function reviewQueue(list: Transaction[], n: number): { count: number; rows: Transaction[] } {
  const unreviewed = list.filter((t) => active(t) && !t.reviewed)
  const rows = [...unreviewed]
    .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.id - a.id)
    .slice(0, n)
  return { count: unreviewed.length, rows }
}

export interface CashFlowDay {
  day: number
  income: number
  expenses: number
  /** Running net total before and after the day. */
  from: number
  to: number
  low: number
  high: number
}

/** One floating-bar entry per day from the first of the month through `throughDay`. */
export function cashFlowDays(list: Transaction[], month: string, throughDay: number): CashFlowDay[] {
  const inc = dailyCents(list, month, throughDay, 'income')
  const exp = dailyCents(list, month, throughDay, 'expense')
  const rows: CashFlowDay[] = []
  let run = 0
  for (let day = 1; day <= throughDay; day++) {
    const from = run
    run += inc[day] - exp[day]
    rows.push({
      day,
      income: inc[day] / 100,
      expenses: exp[day] / 100,
      from: from / 100,
      to: run / 100,
      low: Math.min(from, run) / 100,
      high: Math.max(from, run) / 100,
    })
  }
  return rows
}

export interface Axis {
  min: number
  max: number
  step: number
  ticks: number[]
}

/** Round axis bounds, with a 1, 2, 2.5 or 5 step, that cover `lo`, `hi` and zero. */
export function niceAxis(lo: number, hi: number, target = 4): Axis {
  const low = Math.min(lo, 0)
  const high = Math.max(hi, 0)
  const raw = Math.max(high - low, 1) / target
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const min = Math.floor(low / step) * step
  const max = Math.max(Math.ceil(high / step) * step, min + step)
  const ticks: number[] = []
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Math.round(v * 100) / 100)
  return { min, max, step, ticks }
}

const monthName = (month: string, style: 'long' | 'short') =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1)).toLocaleDateString('en-US', {
    month: style,
    timeZone: 'UTC',
  })

/** "December" for `2026-12`. */
export const longMonth = (month: string) => monthName(month, 'long')
/** "Dec" for `2026-12`. */
export const shortMonth = (month: string) => monthName(month, 'short')
