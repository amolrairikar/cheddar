import { afterEach, describe, expect, it, vi } from 'vitest'
import { tx } from '@/test/fixtures'
import {
  appliedParts,
  draftFromTransaction,
  editedFields,
  fieldsText,
  createRule,
  deleteRule,
  draftOf,
  emptyDraft,
  fetchRules,
  matchLabel,
  newCondition,
  newPart,
  partsTotal,
  patchFor,
  patchRule,
  previewRule,
  previewSummary,
  changeLabel,
  signedAmount,
  shortDate,
  problemOf,
  reorderRules,
  resultMessage,
  summary,
  toPayload,
  type Rule,
  type RuleDraft,
} from './rules'

const rule = (over: Partial<Rule> = {}): Rule => ({
  id: 1,
  name: 'Coffee',
  position: 1,
  enabled: true,
  conditions: [{ field: 'merchant', operator: 'contains', value: 'starbucks' }],
  actions: { fields: { category: 'Dining', tags: ['coffee'] } },
  matched_count: 3,
  ...over,
})

/** A valid draft that sets a category. */
function valid(): RuleDraft {
  const d = emptyDraft()
  d.name = 'Coffee'
  d.conditions[0].value = 'starbucks'
  d.fields.category = { on: true, value: 'Dining' }
  return d
}

describe('problemOf', () => {
  it('accepts a complete draft', () => {
    expect(problemOf(valid())).toBeNull()
  })

  it('needs a name', () => {
    const d = valid()
    d.name = '   '
    expect(problemOf(d)).toBe('Enter a name.')
  })

  it('needs a value in text conditions', () => {
    const d = valid()
    d.conditions[0].value = ' '
    expect(problemOf(d)).toBe('Enter a merchant to match.')
    d.conditions[0] = { ...newCondition('account'), value: '' }
    expect(problemOf(d)).toBe('Enter a account to match.')
  })

  it('needs non-negative numbers in amount conditions', () => {
    const d = valid()
    for (const bad of ['', 'abc', '-1', '1e3', '1.']) {
      d.conditions[0] = { ...newCondition('amount'), value: bad }
      expect(problemOf(d), bad).toBe('Amounts must be numbers of zero or more.')
    }
    d.conditions[0] = { ...newCondition('amount'), value: '6.75' }
    expect(problemOf(d)).toBeNull()
  })

  it('needs a between range in order', () => {
    const d = valid()
    d.conditions[0] = { ...newCondition('amount'), operator: 'between', value: '10', max: '' }
    expect(problemOf(d)).toBe('Amounts must be numbers of zero or more.')
    d.conditions[0].max = '5'
    expect(problemOf(d)).toBe('The smallest amount must not be above the largest.')
    d.conditions[0].max = '10'
    expect(problemOf(d)).toBeNull()
  })

  it('needs something chosen in Set fields, and a value for each choice', () => {
    const d = emptyDraft()
    d.name = 'x'
    d.conditions[0].value = 'a'
    expect(problemOf(d)).toBe('Choose at least one thing for the rule to do.')
    d.fields.category.on = true
    expect(problemOf(d)).toBe('Choose a category.')
    d.fields.category = { on: false, value: '' }
    d.fields.merchant.on = true
    expect(problemOf(d)).toBe('Enter a merchant name.')
    d.fields.merchant = { on: false, value: '' }
    d.fields.tags.on = true
    expect(problemOf(d)).toBe('Add at least one tag.')
    d.fields.tags = { on: false, value: [] }
    d.fields.notes.on = true
    expect(problemOf(d)).toBe('Enter the notes to set.')
    d.fields.notes = { on: true, value: 'n' }
    expect(problemOf(d)).toBeNull()
    d.fields.reviewed.on = true
    expect(problemOf(d)).toBeNull()
  })

  it('checks split percents', () => {
    const d = valid()
    d.mode = 'split'
    d.parts = [newPart('45'), newPart('45')]
    expect(problemOf(d)).toBe('The percents must total 100.')
    d.parts = [newPart('60'), newPart('40')]
    expect(problemOf(d)).toBeNull()
    d.parts = [newPart('33.33'), newPart('33.33'), newPart('33.34')]
    expect(problemOf(d)).toBeNull()
    d.parts = [newPart('0'), newPart('100')]
    expect(problemOf(d)).toBe('Each percent must be above 0 and at most 100.')
    d.parts = [newPart('abc'), newPart('100')]
    expect(problemOf(d)).toBe('Each percent must be above 0 and at most 100.')
    d.parts = [newPart('101'), newPart('')]
    expect(problemOf(d)).toBe('Each percent must be above 0 and at most 100.')
  })

  it('checks split percents with a remainder', () => {
    const d = valid()
    d.mode = 'split'
    d.parts = [newPart('70'), newPart('', true)]
    expect(problemOf(d)).toBeNull()
    expect(partsTotal(d.parts)).toBe(70)
    d.parts = [newPart('100'), newPart('', true)]
    expect(problemOf(d)).toBe('The percents before the remainder must total less than 100.')
  })
})

describe('toPayload', () => {
  it('is null while the draft is not valid', () => {
    expect(toPayload(emptyDraft())).toBeNull()
  })

  it('sends only the included field actions, trimmed', () => {
    const d = valid()
    d.name = ' Coffee '
    d.conditions[0].value = ' starbucks '
    d.fields.tags = { on: true, value: ['coffee'] }
    d.fields.merchant = { on: true, value: ' Starbucks ' }
    d.fields.transaction_type = { on: true, value: 'Income' }
    d.fields.reviewed.on = true
    d.fields.notes = { on: true, value: ' n ' }
    expect(toPayload(d)).toEqual({
      conditions: [{ field: 'merchant', operator: 'contains', value: 'starbucks' }],
      actions: {
        fields: {
          category: 'Dining',
          merchant: 'Starbucks',
          tags: ['coffee'],
          transaction_type: 'Income',
          reviewed: true,
          notes: 'n',
        },
      },
    })
  })

  it('converts every kind of condition', () => {
    const d = valid()
    d.conditions = [
      { ...newCondition('account'), value: ' Chase ' },
      newCondition('type'),
      { ...newCondition('amount'), operator: 'between', value: '5', max: '10' },
      { ...newCondition('amount'), operator: 'at_least', value: '5' },
    ]
    expect(toPayload(d)?.conditions).toEqual([
      { field: 'account', operator: 'is', value: 'Chase' },
      { field: 'type', operator: 'is', value: 'Expense' },
      { field: 'amount', operator: 'between', min: '5', max: '10' },
      { field: 'amount', operator: 'at_least', value: '5' },
    ])
  })

  it('converts split parts, using null for no category', () => {
    const d = valid()
    d.mode = 'split'
    d.parts = [{ ...newPart('70'), category: 'Groceries' }, newPart('', true)]
    expect(toPayload(d)?.actions).toEqual({
      split: [
        { percent: '70', category: 'Groceries' },
        { remainder: true, category: null },
      ],
    })
  })
})

describe('draftOf', () => {
  it('round-trips field rules', () => {
    const r = rule()
    expect(toPayload(draftOf(r))).toEqual({ conditions: r.conditions, actions: r.actions })
  })

  it('round-trips split rules and between conditions', () => {
    const r = rule({
      conditions: [{ field: 'amount', operator: 'between', min: '5', max: '10' }],
      actions: { split: [{ percent: '70', category: 'Groceries' }, { remainder: true, category: null }] },
    })
    const d = draftOf(r)
    expect(d.mode).toBe('split')
    expect(toPayload(d)).toEqual({ conditions: r.conditions, actions: r.actions })
  })

  it('shows what a rule leaves alone as switched off', () => {
    const d = draftOf(rule({ actions: { fields: { reviewed: true, notes: 'n' } } }))
    expect(d.fields.reviewed.on && d.fields.notes.on).toBe(true)
    expect(d.fields.category.on || d.fields.tags.on || d.fields.merchant.on).toBe(false)
  })
})

describe('patchFor', () => {
  it('has only the name when only the name changed', () => {
    const d = draftOf(rule())
    d.name = 'Coffee shops'
    expect(patchFor(rule(), d)).toEqual({ name: 'Coffee shops' })
  })

  it('is empty when nothing changed', () => {
    expect(patchFor(rule(), draftOf(rule()))).toEqual({})
  })

  it('has conditions and actions when they changed', () => {
    const d = draftOf(rule())
    d.conditions[0].value = 'dunkin'
    d.fields.category.value = 'Gas'
    expect(patchFor(rule(), d)).toEqual({
      conditions: [{ field: 'merchant', operator: 'contains', value: 'dunkin' }],
      actions: { fields: { category: 'Gas', tags: ['coffee'] } },
    })
  })
})

describe('text', () => {
  it('summarizes field rules', () => {
    expect(summary(rule())).toBe('Merchant contains “starbucks” → category Dining, tag coffee')
  })

  it('summarizes every condition and action', () => {
    expect(
      summary({
        conditions: [
          { field: 'amount', operator: 'between', min: '5', max: '10' },
          { field: 'amount', operator: 'equals', value: '6' },
          { field: 'amount', operator: 'at_most', value: '9' },
          { field: 'account', operator: 'is', value: 'Chase' },
          { field: 'type', operator: 'is', value: 'Income' },
        ],
        actions: {
          fields: { merchant: 'M', tags: ['a', 'b'], transaction_type: 'Expense', reviewed: true, notes: 'n' },
        },
      }),
    ).toBe(
      'Amount between 5 and 10 and Amount equals 6 and Amount is at most 9 and Account is Chase and Type is Income → merchant M, tags a, b, type Expense, mark reviewed, set notes',
    )
  })

  it('summarizes split rules', () => {
    expect(
      summary({
        conditions: rule().conditions,
        actions: { split: [{ percent: '70', category: 'Groceries' }, { remainder: true, category: null }] },
      }),
    ).toBe('Merchant contains “starbucks” → split 70% Groceries / remainder')
  })

  it('counts matches', () => {
    expect(matchLabel(1)).toBe('1 match')
    expect(matchLabel(0)).toBe('0 matches')
    expect(matchLabel(14)).toBe('14 matches')
  })

  it('reports what a save did', () => {
    expect(resultMessage('Coffee', 'Saved', { changed: 8, skipped: 2 })).toBe(
      'Saved Coffee. 8 transactions changed, 2 skipped because they are reviewed or already split.',
    )
    expect(resultMessage('Coffee', 'Created', { changed: 1, skipped: 0 })).toBe(
      'Created Coffee. 1 transaction changed.',
    )
  })
})

describe('requests', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stub(json: unknown = {}, status = 200) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(json), { status }))
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }
  const lastCall = (m: ReturnType<typeof stub>) => {
    const [url, init] = m.mock.calls.at(-1) as unknown as [string, RequestInit]
    return { url, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined }
  }

  it('lists rules', async () => {
    const m = stub({ rules: [rule()] })
    expect(await fetchRules()).toEqual([rule()])
    expect(lastCall(m)).toMatchObject({ method: 'GET' })
    expect(lastCall(m).url).toMatch(/\/rules$/)
  })

  it('creates, patches, reorders and previews', async () => {
    const payload = toPayload(valid())!
    let m = stub({ rule: rule(), result: { changed: 1, skipped: 0 } })
    await createRule({ name: 'Coffee', ...payload })
    expect(lastCall(m)).toMatchObject({ method: 'POST', body: { name: 'Coffee', ...payload } })
    await patchRule(4, { enabled: false })
    expect(lastCall(m)).toMatchObject({ method: 'PATCH', body: { enabled: false } })
    expect(lastCall(m).url).toMatch(/\/rules\/4$/)
    m = stub({ rules: [] })
    await reorderRules([2, 1])
    expect(lastCall(m)).toMatchObject({ method: 'PUT', body: { ids: [2, 1] } })
    expect(lastCall(m).url).toMatch(/\/rules\/order$/)
    m = stub({ matched: 0, would_change: 0, unchanged: 0, skipped: 0, sample: [] })
    await previewRule({ ...payload, rule_id: 3 })
    expect(lastCall(m)).toMatchObject({ method: 'POST', body: { ...payload, rule_id: 3 } })
    expect(lastCall(m).url).toMatch(/\/rules\/preview$/)
  })

  it('deletes with or without keeping the changes', async () => {
    const m = stub({ changed: 0 })
    await deleteRule(2, false)
    expect(lastCall(m)).toMatchObject({ method: 'DELETE' })
    expect(lastCall(m).url).toMatch(/\/rules\/2$/)
    await deleteRule(2, true)
    expect(lastCall(m).url).toMatch(/\/rules\/2\?keep_changes=true$/)
  })

  it('throws on a failed request', async () => {
    stub({}, 422)
    await expect(createRule({ name: 'x', ...toPayload(valid())! })).rejects.toMatchObject({ status: 422 })
  })
})

describe('rules from a transaction', () => {
  const edited = (pinned: string[], over = {}) =>
    tx({ original_merchant: 'STARBUCKS #4412', merchant: 'Starbucks', pinned_fields: pinned, ...over })

  it('lists the edited fields a rule could repeat, in order, without reviewed', () => {
    expect(editedFields(edited(['reviewed', 'tags', 'category', 'merchant']))).toEqual(['merchant', 'category', 'tags'])
    expect(editedFields(edited(['reviewed']))).toEqual([])
    expect(editedFields(edited([]))).toEqual([])
  })

  it('lists nothing for a transaction in a split', () => {
    expect(editedFields(edited(['category'], { split_group_id: 'g' }))).toEqual([])
  })

  it('words the fields', () => {
    expect(fieldsText([])).toBe('')
    expect(fieldsText(['category'])).toBe('category')
    expect(fieldsText(['category', 'tags'])).toBe('category and tags')
    expect(fieldsText(['merchant', 'transaction_type', 'notes'])).toBe('merchant, type and notes')
    expect(fieldsText(['mystery'])).toBe('mystery')
  })

  it('prefills the draft from the edited fields', () => {
    const draft = draftFromTransaction(
      edited(['merchant', 'category', 'tags', 'transaction_type', 'notes', 'reviewed'], {
        category: 'Dining',
        tags: ['coffee'],
        notes: 'Morning',
      }),
    )
    expect(draft.name).toBe('Starbucks')
    expect(draft.conditions).toHaveLength(1)
    expect(draft.conditions[0]).toMatchObject({ field: 'merchant', operator: 'contains', value: 'STARBUCKS #4412' })
    expect(draft.fields.merchant).toEqual({ on: true, value: 'Starbucks' })
    expect(draft.fields.category).toEqual({ on: true, value: 'Dining' })
    expect(draft.fields.tags).toEqual({ on: true, value: ['coffee'] })
    expect(draft.fields.transaction_type).toEqual({ on: true, value: 'Expense' })
    expect(draft.fields.notes).toEqual({ on: true, value: 'Morning' })
    expect(draft.fields.reviewed.on).toBe(false)
    expect(problemOf(draft)).toBeNull()
  })

  it('leaves out unedited fields, a merchant equal to the original, and cleared values', () => {
    const draft = draftFromTransaction(
      tx({
        original_merchant: 'Shell',
        merchant: 'Shell',
        category: null,
        transaction_type: null,
        notes: null,
        tags: [],
        pinned_fields: ['merchant', 'category', 'tags', 'transaction_type', 'notes'],
      }),
    )
    expect(Object.values(draft.fields).some((f) => f.on)).toBe(false)
    expect(draftFromTransaction(tx({ category: 'Dining', pinned_fields: ['tags'] })).fields.category.on).toBe(false)
  })

  it('describes what a rule did', () => {
    expect(appliedParts({ id: 1, name: 'Coffee', fields: ['category', 'tags'] })).toEqual({
      prefix: 'Set by rule ',
      suffix: ': category and tags.',
    })
    expect(appliedParts({ id: 2, name: 'Costco', fields: ['split'] })).toEqual({ prefix: 'Split by rule ', suffix: '.' })
  })
})


describe('preview text', () => {
  it('accounts for every match in one sentence, leaving out zeros', () => {
    expect(previewSummary({ matched: 8, would_change: 7, unchanged: 1, skipped: 0 })).toBe(
      '8 transactions match: 7 would change, 1 already has these values',
    )
    expect(previewSummary({ matched: 1, would_change: 1, unchanged: 0, skipped: 0 })).toBe('1 transaction matches: 1 would change')
    expect(previewSummary({ matched: 14, would_change: 9, unchanged: 2, skipped: 3 })).toBe(
      '14 transactions match: 9 would change, 2 already have these values, 3 skipped because they are reviewed or already split',
    )
    expect(previewSummary({ matched: 1, would_change: 0, unchanged: 0, skipped: 1 })).toBe(
      '1 transaction matches: 1 skipped because it is reviewed or already split',
    )
  })

  it('words each kind of change', () => {
    expect(changeLabel({ field: 'category', before: 'Dining', after: 'Coffee' })).toBe('Category: Dining → Coffee')
    expect(changeLabel({ field: 'category', before: null, after: 'Coffee' })).toBe('Category: none → Coffee')
    expect(changeLabel({ field: 'tags', before: ['a'], after: ['a', 'b'] })).toBe('Tags: + b')
    expect(changeLabel({ field: 'tags', before: ['a', 'b'], after: ['b', 'c'] })).toBe('Tags: + c, − a')
    expect(changeLabel({ field: 'reviewed', before: false, after: true })).toBe('Marked reviewed')
    expect(changeLabel({ field: 'split', before: null, after: 2 })).toBe('Split into 2 parts')
    expect(changeLabel({ field: 'transaction_type', before: 'Expense', after: 'Income' })).toBe('Type: Expense → Income')
  })

  it('tells money out from money in, and formats a day without a time zone shift', () => {
    expect(signedAmount({ amount: '-4.15', transaction_type: 'Expense' })).toBe('−$4.15')
    expect(signedAmount({ amount: '12.00', transaction_type: 'Income' })).toBe('+$12.00')
    expect(shortDate('2026-12-18')).toBe('Dec 18')
  })
})
