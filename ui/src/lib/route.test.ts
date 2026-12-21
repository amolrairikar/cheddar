import { describe, expect, it } from 'vitest'
import { openIdFromHash, parseRoute } from './route'

describe('parseRoute', () => {
  it('knows every page', () => {
    expect(parseRoute('#investments')).toBe('investments')
    expect(parseRoute('#transactions')).toBe('transactions')
    expect(parseRoute('#recurring')).toBe('recurring')
    expect(parseRoute('#settings/categories')).toBe('settings/categories')
    expect(parseRoute('#/Settings/Categories')).toBe('settings/categories')
  })

  it('defaults to investments for an empty hash', () => {
    expect(parseRoute('')).toBe('investments')
    expect(parseRoute('#')).toBe('investments')
  })

  it('defaults to investments for an unknown hash', () => {
    expect(parseRoute('#nowhere')).toBe('investments')
    expect(parseRoute('#transactionsx')).toBe('investments')
    expect(parseRoute('#settings')).toBe('investments')
    expect(parseRoute('#settings/other')).toBe('investments')
  })
})

describe('query in the hash', () => {
  it('chooses the page by the part before the ?', () => {
    expect(parseRoute('#transactions?open=12')).toBe('transactions')
    expect(parseRoute('#recurring?x=1')).toBe('recurring')
    expect(parseRoute('#nowhere?open=12')).toBe('investments')
  })

  it('reads the id to open', () => {
    expect(openIdFromHash('#transactions?open=12')).toBe(12)
    expect(openIdFromHash('#transactions')).toBeNull()
    expect(openIdFromHash('#transactions?open=abc')).toBeNull()
    expect(openIdFromHash('#transactions?open=-1')).toBeNull()
    expect(openIdFromHash('#transactions?open=')).toBeNull()
  })
})
