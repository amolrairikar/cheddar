import type { Category } from './transactions'

/** Tints from light to dark across eight hues, then a row of neutrals: 40 swatches. */
const HUES = [6, 28, 46, 95, 160, 205, 250, 310]
const TINTS: [lightness: number, saturation: number][] = [
  [72, 52],
  [58, 58],
  [46, 62],
  [34, 56],
]
const NEUTRAL_LIGHTNESS = [90, 78, 66, 54, 42, 30, 20, 10]

function hsl(h: number, saturation: number, lightness: number): string {
  const s = saturation / 100
  const l = lightness / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return `#${[channel(0), channel(8), channel(4)]
    .map((x) => Math.round(x * 255).toString(16).padStart(2, '0'))
    .join('')}`
}

export const PALETTE: string[] = [
  ...TINTS.flatMap(([lightness, saturation]) => HUES.map((hue) => hsl(hue, saturation, lightness))),
  ...NEUTRAL_LIGHTNESS.map((lightness) => hsl(40, 6, lightness)),
]

const HEX = /^#[0-9a-f]{6}$/i

export function isHexColor(value: string): boolean {
  return HEX.test(value)
}

/** The text a user typed as a color: a leading # is added if they left it off. */
export function normalizeHex(value: string): string {
  const trimmed = value.trim()
  return trimmed !== '' && !trimmed.startsWith('#') ? `#${trimmed}` : trimmed
}

export const MAX_NAME_LENGTH = 50

export const NAME_REQUIRED = 'Enter a name.'
export const NAME_TAKEN = 'A category with this name already exists.'

/**
 * What is wrong with a category name, or null. A name may match its own category (`own`) in any
 * letter case, so only the case of a name can be changed.
 */
export function nameProblem(name: string, categories: Category[], own: string | null): string | null {
  const trimmed = name.trim()
  if (trimmed === '') return NAME_REQUIRED
  const taken = categories.some(
    (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.name !== own,
  )
  return taken ? NAME_TAKEN : null
}

export function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'transaction' : 'transactions'}`
}

/** Categories of one group, ordered by name ignoring case. */
export function inGroup(categories: Category[], group: Category['group']): Category[] {
  return categories
    .filter((c) => c.group === group)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}
