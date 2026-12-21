import { describe, expect, it } from 'vitest'
import { parseRoute } from './route'

describe('parseRoute', () => {
  it('knows every page', () => {
    expect(parseRoute('#investments')).toBe('investments')
    expect(parseRoute('#transactions')).toBe('transactions')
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
