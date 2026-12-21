import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RULE,
  badgeText,
  calendarWeeks,
  daysLate,
  monthLabel,
  nextOccurrences,
  occurrenceKey,
  ordinal,
  ruleSummary,
  shiftMonth,
  signedAmount,
  type Occurrence,
  type RecurrenceRule,
} from './recurring'

const rule = (over: Partial<RecurrenceRule> = {}): RecurrenceRule => ({ ...DEFAULT_RULE, ...over })
const every = (n: number, unit: 'days' | 'weeks' | 'months' | 'years') =>
  rule({ frequency: 'custom', interval: { every: n, unit } })
const nth = (n: 1 | 2 | 3 | 4 | -1, weekday: 'monday' | 'thursday' | 'friday') =>
  rule({ frequency: 'custom', nth_weekday: { nth: n, weekday } })

describe('ruleSummary', () => {
  it('words every preset', () => {
    const a = '2026-12-14' // a Monday
    expect(ruleSummary(rule({ frequency: 'weekly' }), a)).toBe('Weekly on Mondays')
    expect(ruleSummary(rule({ frequency: 'biweekly' }), a)).toBe('Every 2 weeks on Mondays')
    expect(ruleSummary(rule(), a)).toBe('Monthly on the 14th')
    expect(ruleSummary(rule({ frequency: 'quarterly' }), a)).toBe('Quarterly on the 14th')
    expect(ruleSummary(rule({ frequency: 'semiannual' }), a)).toBe('Every 6 months on the 14th')
    expect(ruleSummary(rule({ frequency: 'yearly' }), a)).toBe('Yearly on Dec 14')
  })

  it('words the custom forms', () => {
    const a = '2026-12-14'
    expect(ruleSummary(every(3, 'weeks'), a)).toBe('Every 3 weeks on Mondays')
    expect(ruleSummary(every(5, 'days'), a)).toBe('Every 5 days')
    expect(ruleSummary(every(1, 'days'), a)).toBe('Every day')
    expect(ruleSummary(every(2, 'months'), a)).toBe('Every 2 months on the 14th')
    expect(ruleSummary(every(2, 'years'), a)).toBe('Every 2 years on Dec 14')
    expect(ruleSummary(nth(4, 'thursday'), a)).toBe('Monthly on the 4th Thursday')
    expect(ruleSummary(nth(-1, 'friday'), a)).toBe('Monthly on the last Friday')
    expect(ruleSummary(rule({ frequency: 'custom' }), a)).toBe('Custom schedule')
  })

  it('appends the end', () => {
    const a = '2026-12-14'
    expect(ruleSummary(rule({ end: { type: 'on_date', date: '2027-03-01' } }), a)).toBe(
      'Monthly on the 14th until Mar 1, 2027',
    )
    expect(ruleSummary(rule({ end: { type: 'after_count', count: 12 } }), a)).toBe('Monthly on the 14th, 12 times')
  })

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '31st',
    ])
  })
})

describe('nextOccurrences', () => {
  it('steps monthly and clamps to the end of the month', () => {
    expect(nextOccurrences(rule(), '2026-12-31', 3)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
    expect(nextOccurrences(rule(), '2026-12-14', 3)).toEqual(['2027-01-14', '2027-02-14', '2027-03-14'])
  })

  it('steps by days and weeks', () => {
    expect(nextOccurrences(rule({ frequency: 'weekly' }), '2026-12-14', 2)).toEqual(['2026-12-21', '2026-12-28'])
    expect(nextOccurrences(rule({ frequency: 'biweekly' }), '2026-12-14', 2)).toEqual(['2026-12-28', '2027-01-11'])
    expect(nextOccurrences(every(3, 'weeks'), '2026-12-14', 3)).toEqual(['2027-01-04', '2027-01-25', '2027-02-15'])
    expect(nextOccurrences(every(10, 'days'), '2026-12-14', 2)).toEqual(['2026-12-24', '2027-01-03'])
  })

  it('steps quarterly, half-yearly, yearly and by months and years', () => {
    expect(nextOccurrences(rule({ frequency: 'quarterly' }), '2026-12-14', 2)).toEqual(['2027-03-14', '2027-06-14'])
    expect(nextOccurrences(rule({ frequency: 'semiannual' }), '2026-12-14', 2)).toEqual(['2027-06-14', '2027-12-14'])
    expect(nextOccurrences(rule({ frequency: 'yearly' }), '2028-02-29', 2)).toEqual(['2029-02-28', '2030-02-28'])
    expect(nextOccurrences(every(2, 'months'), '2026-12-14', 2)).toEqual(['2027-02-14', '2027-04-14'])
    expect(nextOccurrences(every(2, 'years'), '2026-12-14', 1)).toEqual(['2028-12-14'])
  })

  it('finds the nth and last weekday of a month', () => {
    expect(nextOccurrences(nth(4, 'thursday'), '2026-12-14', 3)).toEqual(['2026-12-24', '2027-01-28', '2027-02-25'])
    expect(nextOccurrences(nth(-1, 'friday'), '2026-12-14', 3)).toEqual(['2026-12-25', '2027-01-29', '2027-02-26'])
    expect(nextOccurrences(nth(1, 'monday'), '2026-12-14', 2)).toEqual(['2027-01-04', '2027-02-01'])
  })

  it('does not include the transaction date itself', () => {
    expect(nextOccurrences(nth(4, 'thursday'), '2026-12-24', 1)).toEqual(['2027-01-28'])
  })

  it('stops at an end date', () => {
    const r = rule({ frequency: 'weekly', end: { type: 'on_date', date: '2026-12-28' } })
    expect(nextOccurrences(r, '2026-12-14', 3)).toEqual(['2026-12-21', '2026-12-28'])
    expect(nextOccurrences(rule({ end: { type: 'on_date', date: '2026-12-01' } }), '2026-12-14', 3)).toEqual([])
  })

  it('stops after a count that includes the transaction itself', () => {
    const r = rule({ frequency: 'weekly', end: { type: 'after_count', count: 3 } })
    expect(nextOccurrences(r, '2026-12-14', 3)).toEqual(['2026-12-21', '2026-12-28'])
  })
})

const occ = (over: Partial<Occurrence> = {}): Occurrence => ({
  recurring_transaction_id: 7,
  merchant: 'Allstate Auto',
  amount: '412.00',
  transaction_type: 'Expense',
  account: 'Chase',
  category: null,
  expected_date: '2026-12-15',
  status: 'late',
  posted_date: null,
  matched_transaction_id: null,
  matched_amount: null,
  recurrence: { ...DEFAULT_RULE, anchor_date: '2026-11-15' },
  ...over,
})

describe('status helpers', () => {
  it('counts late days from the posted date, or from today when nothing matched', () => {
    expect(daysLate(occ({ expected_date: '2026-12-18', posted_date: '2026-12-23' }), '2026-12-21')).toBe(5)
    expect(daysLate(occ(), '2026-12-21')).toBe(6)
  })

  it('words the badge', () => {
    expect(badgeText(occ({ status: 'on_time', posted_date: '2026-12-15' }), '2026-12-21')).toBe('On time')
    expect(badgeText(occ({ expected_date: '2026-12-18', posted_date: '2026-12-23' }), '2026-12-21')).toBe('Late · 5 days')
    expect(badgeText(occ(), '2026-12-21')).toBe('Late · 6 days')
    expect(badgeText(occ({ expected_date: '2026-12-20' }), '2026-12-21')).toBe('Late · 1 day')
    expect(badgeText(occ({ status: 'pending', expected_date: '2026-12-25' }), '2026-12-21')).toBe('Pending · Upcoming')
    expect(badgeText(occ({ status: 'pending', expected_date: '2026-12-21' }), '2026-12-21')).toBe('Pending')
  })

  it('signs amounts by direction', () => {
    const fmt = (n: number) => `$${n}`
    expect(signedAmount(occ(), fmt)).toBe('−$412')
    expect(signedAmount(occ({ amount: '3200', transaction_type: 'Income' }), fmt)).toBe('+$3200')
  })

  it('keys an occurrence by rule and date', () => {
    expect(occurrenceKey(occ())).toBe('7:2026-12-15')
  })
})

describe('months', () => {
  it('moves and labels months', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 0)).toBe('2026-12')
    expect(monthLabel('2026-12')).toBe('December 2026')
  })

  it('lays out Sunday-first weeks with neighbouring days', () => {
    const weeks = calendarWeeks('2026-12')
    expect(weeks).toHaveLength(5)
    expect(weeks[0]).toEqual([
      '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05',
    ])
    expect(weeks[4][6]).toBe('2027-01-02')
    expect(calendarWeeks('2026-02')).toHaveLength(4) // Feb 2026 starts on a Sunday and has 28 days
    expect(calendarWeeks('2026-08')).toHaveLength(6)
  })
})
