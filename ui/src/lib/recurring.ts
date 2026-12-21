import { request } from './transactions'

export type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly' | 'custom'
export type Unit = 'days' | 'weeks' | 'months' | 'years'
export type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'
export type Nth = 1 | 2 | 3 | 4 | -1
export type EndType = 'never' | 'on_date' | 'after_count'

export interface RuleEnd {
  type: EndType
  date?: string
  count?: number
}

/** A rule as sent to the API. */
export interface RecurrenceRule {
  frequency: Frequency
  interval: { every: number; unit: Unit } | null
  nth_weekday: { nth: Nth; weekday: Weekday } | null
  end: RuleEnd
  /** Exact absolute amount, or null to match any amount. */
  amount: string | null
}

/** A rule as stored: the rule and the date it started on. */
export interface Recurrence extends RecurrenceRule {
  anchor_date: string
}

export type Status = 'on_time' | 'late' | 'pending'

export interface Occurrence {
  recurring_transaction_id: number
  merchant: string
  amount: string
  transaction_type: 'Income' | 'Expense'
  account: string
  category: string | null
  expected_date: string
  status: Status
  posted_date: string | null
  matched_transaction_id: number | null
  matched_amount: string | null
  recurrence: Recurrence
}

export interface RecurringResponse {
  month: string
  today: string
  grace_days: number
  occurrences: Occurrence[]
  summary: { on_time: number; late: number; pending: number; expected_out: string; expected_in: string }
}

export function fetchRecurring(month: string, signal?: AbortSignal): Promise<RecurringResponse> {
  return request('recurring', `/recurring?month=${month}`, { signal })
}

/** The rule of a stored recurrence, as the API accepts it. */
export function ruleOf(r: Recurrence): RecurrenceRule {
  return { frequency: r.frequency, interval: r.interval, nth_weekday: r.nth_weekday, end: r.end, amount: r.amount }
}

export const DEFAULT_RULE: RecurrenceRule = {
  frequency: 'monthly',
  interval: null,
  nth_weekday: null,
  end: { type: 'never' },
  amount: null,
}

export const PRESETS: { value: Exclude<Frequency, 'custom'>; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'semiannual', label: 'Every 6 months' },
  { value: 'yearly', label: 'Yearly' },
]

export const WEEKDAYS: Weekday[] = [
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
]
export const NTHS: { value: Nth; label: string }[] = [
  { value: 1, label: '1st' },
  { value: 2, label: '2nd' },
  { value: 3, label: '3rd' },
  { value: 4, label: '4th' },
  { value: -1, label: 'last' },
]
export const UNITS: Unit[] = ['days', 'weeks', 'months', 'years']

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// ---------------------------------------------------------------- dates (whole UTC days)

const DAY_MS = 86_400_000
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const toDays = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS)
}
const fromDays = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10)
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
/** 0 = Monday. */
const weekdayOf = (days: number) => (((days + 3) % 7) + 7) % 7

function shortDate(s: string, withYear = true): string {
  const [y, m, d] = s.split('-').map(Number)
  return `${MONTH_NAMES[m - 1]} ${d}${withYear ? `, ${y}` : ''}`
}
export const formatShortDate = shortDate

export function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

function nthWeekdayOf(year: number, month: number, nth: Nth, weekday: number): number | null {
  if (nth === -1) {
    const last = Math.round(Date.UTC(year, month, 0) / DAY_MS)
    return last - ((weekdayOf(last) - weekday + 7) % 7)
  }
  const first = Math.round(Date.UTC(year, month - 1, 1) / DAY_MS)
  const day = first + ((weekday - weekdayOf(first) + 7) % 7) + (nth - 1) * 7
  return day < first + daysInMonth(year, month) ? day : null
}

const MONTH_STEPS: Record<string, number> = { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12 }
const DAY_STEPS: Record<string, number> = { weekly: 7, biweekly: 14 }
const UNIT_DAYS: Record<string, number> = { days: 1, weeks: 7 }
const UNIT_MONTHS: Record<string, number> = { months: 1, years: 12 }

/** Scheduled dates from `anchor` on, stopping after `limit` dates or when `stop` says so. */
function* scheduled(rule: RecurrenceRule, anchor: string): Generator<string> {
  const start = toDays(anchor)
  const [ay, am, ad] = anchor.split('-').map(Number)
  const weekday = rule.nth_weekday ? WEEKDAYS.indexOf(rule.nth_weekday.weekday) : 0
  let dayStep = DAY_STEPS[rule.frequency] ?? 0
  let monthStep = MONTH_STEPS[rule.frequency] ?? 0
  if (rule.frequency === 'custom' && rule.interval) {
    const { every, unit } = rule.interval
    if (unit in UNIT_DAYS) dayStep = every * UNIT_DAYS[unit]
    else monthStep = every * UNIT_MONTHS[unit]
  }
  if (dayStep) {
    for (let k = 0; ; k++) yield fromDays(start + k * dayStep)
  }
  const index = ay * 12 + (am - 1)
  const stepMonths = monthStep || 1
  for (let k = 0; ; k++) {
    const i = index + k * stepMonths
    const y = Math.floor(i / 12)
    const m = (i % 12) + 1
    if (rule.nth_weekday) {
      const day = nthWeekdayOf(y, m, rule.nth_weekday.nth, weekday)
      if (day !== null && day >= start) yield fromDays(day)
    } else {
      yield fromDays(Math.round(Date.UTC(y, m - 1, Math.min(ad, daysInMonth(y, m))) / DAY_MS))
    }
  }
}

/** The next `count` dates after `anchor` the rule schedules, within its end. */
export function nextOccurrences(rule: RecurrenceRule, anchor: string, count: number): string[] {
  const result: string[] = []
  let n = 0
  for (const date of scheduled(rule, anchor)) {
    n++
    if (rule.end.type === 'after_count' && n > (rule.end.count ?? Infinity)) break
    if (rule.end.type === 'on_date' && rule.end.date && date > rule.end.date) break
    if (date > anchor) result.push(date)
    if (result.length >= count) break
  }
  return result
}

/** The schedule in plain words, such as "Monthly on the 14th" or "Every 3 weeks on Mondays". */
export function ruleSummary(rule: RecurrenceRule, anchor: string): string {
  const [, m, d] = anchor.split('-').map(Number)
  const weekday = `${cap(WEEKDAYS[weekdayOf(toDays(anchor))])}s`
  const onDay = `on the ${ordinal(d)}`
  let text: string
  if (rule.frequency === 'weekly') text = `Weekly on ${weekday}`
  else if (rule.frequency === 'biweekly') text = `Every 2 weeks on ${weekday}`
  else if (rule.frequency === 'monthly') text = `Monthly ${onDay}`
  else if (rule.frequency === 'quarterly') text = `Quarterly ${onDay}`
  else if (rule.frequency === 'semiannual') text = `Every 6 months ${onDay}`
  else if (rule.frequency === 'yearly') text = `Yearly on ${MONTH_NAMES[m - 1]} ${d}`
  else if (rule.nth_weekday) {
    const { nth, weekday: w } = rule.nth_weekday
    text = `Monthly on the ${nth === -1 ? 'last' : ordinal(nth)} ${cap(w)}`
  } else if (rule.interval) {
    const { every, unit } = rule.interval
    const singular = unit.slice(0, -1)
    const every_ = every === 1 ? `Every ${singular}` : `Every ${every} ${unit}`
    if (unit === 'days') text = every_
    else if (unit === 'weeks') text = `${every_} on ${weekday}`
    else if (unit === 'months') text = `${every_} ${onDay}`
    else text = `${every_} on ${MONTH_NAMES[m - 1]} ${d}`
  } else text = 'Custom schedule'
  if (rule.end.type === 'on_date' && rule.end.date) text += ` until ${shortDate(rule.end.date)}`
  if (rule.end.type === 'after_count' && rule.end.count) text += `, ${rule.end.count} times`
  return text
}

// ---------------------------------------------------------------- occurrences

export const occurrenceKey = (o: Pick<Occurrence, 'recurring_transaction_id' | 'expected_date'>) =>
  `${o.recurring_transaction_id}:${o.expected_date}`

export const STATUS_LABEL: Record<Status, string> = { on_time: 'On time', late: 'Late', pending: 'Pending' }

/** Whole days from one YYYY-MM-DD date to another. */
export const daysBetween = (from: string, to: string) => toDays(to) - toDays(from)

/** How late an occurrence is: counted from the posted date, or from today when nothing matched. */
export function daysLate(o: Occurrence, today: string): number {
  return daysBetween(o.expected_date, o.posted_date ?? today)
}

/** The status badge text: "On time", "Late · 5 days", "Pending · Upcoming". */
export function badgeText(o: Occurrence, today: string): string {
  if (o.status === 'late') {
    const n = daysLate(o, today)
    return `Late · ${n} ${n === 1 ? 'day' : 'days'}`
  }
  if (o.status === 'pending' && o.expected_date > today) return 'Pending · Upcoming'
  return STATUS_LABEL[o.status]
}

/** The amount as a signed value: plus for income, minus for expense. */
export function signedAmount(o: Pick<Occurrence, 'amount' | 'transaction_type'>, format: (n: number) => string): string {
  return `${o.transaction_type === 'Income' ? '+' : '−'}${format(Math.abs(Number(o.amount)))}`
}

/** The month of `YYYY-MM` moved by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const i = y * 12 + (m - 1) + delta
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** Sunday-first weeks covering the month: each day is a YYYY-MM-DD date. */
export function calendarWeeks(month: string): string[][] {
  const [y, m] = month.split('-').map(Number)
  const first = Math.round(Date.UTC(y, m - 1, 1) / DAY_MS)
  const last = first + daysInMonth(y, m) - 1
  const start = first - ((weekdayOf(first) + 1) % 7)
  const end = last + (6 - ((weekdayOf(last) + 1) % 7))
  const weeks: string[][] = []
  for (let day = start; day <= end; day += 7) {
    weeks.push(Array.from({ length: 7 }, (_, i) => fromDays(day + i)))
  }
  return weeks
}
