/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
const token = (name: string) => {
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!match) throw new Error(`missing token ${name}`)
  return match[1]
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('recurring status colors', () => {
  it.each(['on-time', 'late', 'pending'])('%s text is readable on its background', (name) => {
    expect(contrast(token(`status-${name}`), token(`status-${name}-bg`))).toBeGreaterThanOrEqual(4.5)
  })

  it('each status has its own colors', () => {
    const fg = ['on-time', 'late', 'pending'].map((n) => token(`status-${n}`))
    expect(new Set(fg).size).toBe(3)
  })
})

describe('dashboard chart colors', () => {
  const card = '#ffffff'

  it.each(['gain', 'status-pending-line', 'loss', 'chart-muted', 'chart-5'])('the %s line is visible on a card', (name) => {
    expect(contrast(token(name), card)).toBeGreaterThanOrEqual(3)
  })

  it('tooltip text is readable on the dark tooltip', () => {
    expect(contrast('#ffffff', token('foreground'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(token('border'), token('foreground'))).toBeGreaterThanOrEqual(4.5)
  })

  it('the three pace colors differ', () => {
    expect(new Set(['gain', 'status-pending-line', 'loss'].map(token)).size).toBe(3)
  })
})
