import { expect, it } from 'vitest'
import { formatChange, formatCompact, formatDate } from './format'

it('formats compact axis values', () => {
  expect(formatCompact(950)).toBe('$950')
  expect(formatCompact(12000)).toBe('$12k')
  expect(formatCompact(1_250_000)).toBe('$1.25M')
})

it('formats signed changes', () => {
  expect(formatChange(1000, 10)).toBe('+$1,000 (+10.0%)')
  expect(formatChange(-250, -2.5)).toBe('−$250 (−2.5%)')
})

it('formats dates in UTC', () => {
  expect(formatDate(Date.UTC(2026, 10, 1))).toBe('Nov 1, 2026')
})
