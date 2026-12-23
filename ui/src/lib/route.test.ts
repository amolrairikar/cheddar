import { describe, expect, it } from 'vitest'
import { openIdFromHash, parseRoute, tabFromHash } from './route'

describe('parseRoute', () => {
  it('knows every page', () => {
    expect(parseRoute('#dashboard')).toBe('dashboard')
    expect(parseRoute('#investments')).toBe('investments')
    expect(parseRoute('#transactions')).toBe('transactions')
    expect(parseRoute('#recurring')).toBe('recurring')
    expect(parseRoute('#reports')).toBe('reports')
    expect(parseRoute('#settings/categories')).toBe('settings/categories')
    expect(parseRoute('#/Settings/Categories')).toBe('settings/categories')
    expect(parseRoute('#settings/rules')).toBe('settings/rules')
    expect(parseRoute('#/Settings/Rules')).toBe('settings/rules')
    expect(parseRoute('#settings/account')).toBe('settings/account')
  })

  it('defaults to the dashboard for an empty hash', () => {
    expect(parseRoute('')).toBe('dashboard')
    expect(parseRoute('#')).toBe('dashboard')
  })

  it('defaults to the dashboard for an unknown hash', () => {
    expect(parseRoute('#nowhere')).toBe('dashboard')
    expect(parseRoute('#transactionsx')).toBe('dashboard')
    expect(parseRoute('#settings')).toBe('dashboard')
    expect(parseRoute('#settings/other')).toBe('dashboard')
  })
})

describe('query in the hash', () => {
  it('chooses the page by the part before the ?', () => {
    expect(parseRoute('#transactions?open=12')).toBe('transactions')
    expect(parseRoute('#recurring?x=1')).toBe('recurring')
    expect(parseRoute('#dashboard?x=1')).toBe('dashboard')
    expect(parseRoute('#nowhere?open=12')).toBe('dashboard')
  })

  it('reads the id to open', () => {
    expect(openIdFromHash('#transactions?open=12')).toBe(12)
    expect(openIdFromHash('#transactions')).toBeNull()
    expect(openIdFromHash('#transactions?open=abc')).toBeNull()
    expect(openIdFromHash('#transactions?open=-1')).toBeNull()
    expect(openIdFromHash('#transactions?open=')).toBeNull()
  })
})

describe('tabFromHash', () => {
  it('reads the review tab', () => {
    expect(tabFromHash('#transactions?tab=review')).toBe('review')
    expect(tabFromHash('#transactions?open=12&tab=review')).toBe('review')
  })

  it('ignores a missing or unknown tab', () => {
    expect(tabFromHash('#transactions')).toBeNull()
    expect(tabFromHash('#transactions?tab=nowhere')).toBeNull()
    expect(tabFromHash('#transactions?tab=')).toBeNull()
  })
})
