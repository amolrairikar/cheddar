import { describe, expect, it } from 'vitest'
import { parseRoute } from './route'

describe('parseRoute', () => {
  it('knows both pages', () => {
    expect(parseRoute('#investments')).toBe('investments')
    expect(parseRoute('#transactions')).toBe('transactions')
  })

  it('defaults to investments for an empty hash', () => {
    expect(parseRoute('')).toBe('investments')
    expect(parseRoute('#')).toBe('investments')
  })

  it('defaults to investments for an unknown hash', () => {
    expect(parseRoute('#nowhere')).toBe('investments')
    expect(parseRoute('#transactionsx')).toBe('investments')
  })
})
