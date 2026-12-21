import { describe, expect, it } from 'vitest'
import {
  countLabel,
  inGroup,
  isHexColor,
  NAME_REQUIRED,
  NAME_TAKEN,
  nameProblem,
  normalizeHex,
  PALETTE,
} from './categories'
import type { Category } from './transactions'

const cat = (name: string, group: Category['group'] = 'Expenses'): Category => ({
  name,
  color: '#112233',
  group,
  transaction_count: 0,
})

describe('palette', () => {
  it('has 40 distinct valid colors', () => {
    expect(PALETTE).toHaveLength(40)
    expect(new Set(PALETTE).size).toBe(40)
    expect(PALETTE.every(isHexColor)).toBe(true)
  })
})

describe('hex colors', () => {
  it('accepts six hex digits with a leading #', () => {
    expect(isHexColor('#c8553d')).toBe(true)
    expect(isHexColor('#C8553D')).toBe(true)
    for (const bad of ['#12', '#12345g', '#1234567', 'c8553d', '']) expect(isHexColor(bad)).toBe(false)
  })

  it('adds a missing #', () => {
    expect(normalizeHex(' c8553d ')).toBe('#c8553d')
    expect(normalizeHex('#c8553d')).toBe('#c8553d')
    expect(normalizeHex('')).toBe('')
  })
})

describe('nameProblem', () => {
  const list = [cat('Dining'), cat('Travel'), cat('Bonus', 'Income')]

  it('requires a name', () => {
    expect(nameProblem('   ', list, null)).toBe(NAME_REQUIRED)
  })

  it('rejects another category ignoring case, in either group', () => {
    expect(nameProblem('travel', list, null)).toBe(NAME_TAKEN)
    expect(nameProblem(' bonus ', list, 'Dining')).toBe(NAME_TAKEN)
  })

  it("allows a category's own name, so only its case can change", () => {
    expect(nameProblem('DINING', list, 'Dining')).toBeNull()
    expect(nameProblem('Eating Out', list, 'Dining')).toBeNull()
  })
})

describe('listing', () => {
  it('counts transactions with the right plural', () => {
    expect(countLabel(0)).toBe('0 transactions')
    expect(countLabel(1)).toBe('1 transaction')
    expect(countLabel(11)).toBe('11 transactions')
  })

  it('lists one group ordered by name ignoring case', () => {
    const list = [cat('travel'), cat('Auto'), cat('Bonus', 'Income'), cat('Dining')]
    expect(inGroup(list, 'Expenses').map((c) => c.name)).toEqual(['Auto', 'Dining', 'travel'])
    expect(inGroup(list, 'Income').map((c) => c.name)).toEqual(['Bonus'])
  })
})
