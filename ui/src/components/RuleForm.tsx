import { useEffect, useId, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { TagEditor } from '@/components/TagEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  FIELD_LABELS,
  changeLabel,
  MAX_CONDITIONS,
  MAX_PARTS,
  OPERATORS,
  newCondition,
  newPart,
  partsTotal,
  previewRule,
  previewSummary,
  shortDate,
  signedAmount,
  toPayload,
  type ConditionDraft,
  type ConditionField,
  type FieldsDraft,
  type PartDraft,
  type Preview,
  type PreviewSample,
  type RuleDraft,
} from '@/lib/rules'
import { type Category } from '@/lib/transactions'
import { cn } from '@/lib/utils'

const selectClass =
  'h-10 rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

const PREVIEW_DELAY_MS = 400

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2 text-sm font-medium">{title}</legend>
      {children}
    </fieldset>
  )
}

function CategorySelect({
  categories,
  value,
  label,
  onChange,
}: {
  categories: Category[]
  value: string
  label: string
  onChange: (value: string) => void
}) {
  return (
    <select aria-label={label} value={value} className={cn(selectClass, 'min-w-0 flex-1')} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label === 'Category' ? 'Choose a category' : 'No category'}</option>
      {categories.map((c) => (
        <option key={c.name} value={c.name}>
          {c.name}
        </option>
      ))}
    </select>
  )
}

function ConditionRow({
  condition: c,
  accounts,
  listId,
  canRemove,
  onChange,
  onRemove,
}: {
  condition: ConditionDraft
  accounts: string[]
  listId: string
  canRemove: boolean
  onChange: (c: ConditionDraft) => void
  onRemove: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Field"
        value={c.field}
        className={selectClass}
        onChange={(e) => onChange({ ...newCondition(e.target.value as ConditionField), key: c.key })}
      >
        {(Object.keys(FIELD_LABELS) as ConditionField[]).map((f) => (
          <option key={f} value={f}>
            {FIELD_LABELS[f]}
          </option>
        ))}
      </select>
      <select
        aria-label="Operator"
        value={c.operator}
        className={selectClass}
        onChange={(e) => onChange({ ...c, operator: e.target.value })}
      >
        {OPERATORS[c.field].map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {c.field === 'type' ? (
        <select aria-label="Value" value={c.value} className={selectClass} onChange={(e) => onChange({ ...c, value: e.target.value })}>
          <option value="Expense">Expense</option>
          <option value="Income">Income</option>
        </select>
      ) : c.field === 'amount' && c.operator === 'between' ? (
        <>
          <Input
            aria-label="Minimum"
            inputMode="decimal"
            value={c.value}
            placeholder="Min"
            className="h-10 w-24 flex-none"
            onChange={(e) => onChange({ ...c, value: e.target.value })}
          />
          <span className="text-sm text-muted-foreground">and</span>
          <Input
            aria-label="Maximum"
            inputMode="decimal"
            value={c.max}
            placeholder="Max"
            className="h-10 w-24 flex-none"
            onChange={(e) => onChange({ ...c, max: e.target.value })}
          />
        </>
      ) : (
        <Input
          aria-label="Value"
          list={c.field === 'account' ? listId : undefined}
          inputMode={c.field === 'amount' ? 'decimal' : undefined}
          value={c.value}
          placeholder={c.field === 'merchant' ? 'e.g. starbucks' : c.field === 'amount' ? 'e.g. 5.00' : 'e.g. Chase Sapphire'}
          className="h-10 min-w-[8rem] flex-1"
          onChange={(e) => onChange({ ...c, value: e.target.value })}
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Remove condition"
        disabled={!canRemove}
        onClick={onRemove}
      >
        <X aria-hidden />
      </Button>
      {c.field === 'account' && (
        <datalist id={listId}>
          {accounts.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      )}
    </div>
  )
}

function Check({
  label,
  on,
  onChange,
  children,
}: {
  label: string
  on: boolean
  onChange: (on: boolean) => void
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
      <label className="flex min-h-10 w-40 flex-none items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 accent-primary"
        />
        {label}
      </label>
      {children && <div className="flex min-w-[10rem] flex-1 items-center">{children}</div>}
    </div>
  )
}

function FieldRows({
  fields,
  categories,
  tagSuggestions,
  onChange,
}: {
  fields: FieldsDraft
  categories: Category[]
  tagSuggestions: string[]
  onChange: (f: FieldsDraft) => void
}) {
  // Editing a value includes its action, so the user does not also have to tick the box.
  return (
    <div className="flex flex-col gap-2">
      <Check label="Set category" on={fields.category.on} onChange={(on) => onChange({ ...fields, category: { ...fields.category, on } })}>
        <CategorySelect
          categories={categories}
          label="Category"
          value={fields.category.value}
          onChange={(value) => onChange({ ...fields, category: { on: true, value } })}
        />
      </Check>
      <Check label="Rename merchant" on={fields.merchant.on} onChange={(on) => onChange({ ...fields, merchant: { ...fields.merchant, on } })}>
        <Input
          aria-label="Merchant name"
          value={fields.merchant.value}
          placeholder="e.g. Starbucks"
          className="h-10"
          onChange={(e) => onChange({ ...fields, merchant: { on: true, value: e.target.value } })}
        />
      </Check>
      <Check label="Add tags" on={fields.tags.on} onChange={(on) => onChange({ ...fields, tags: { ...fields.tags, on } })}>
        <div className="min-w-0 flex-1">
          <TagEditor
            tags={fields.tags.value}
            suggestions={tagSuggestions}
            onChange={(value) => onChange({ ...fields, tags: { on: value.length > 0, value } })}
          />
        </div>
      </Check>
      <Check
        label="Set type"
        on={fields.transaction_type.on}
        onChange={(on) => onChange({ ...fields, transaction_type: { ...fields.transaction_type, on } })}
      >
        <select
          aria-label="Type to set"
          value={fields.transaction_type.value}
          className={selectClass}
          onChange={(e) =>
            onChange({ ...fields, transaction_type: { on: true, value: e.target.value as 'Income' | 'Expense' } })
          }
        >
          <option value="Expense">Expense</option>
          <option value="Income">Income</option>
        </select>
      </Check>
      <Check label="Mark reviewed" on={fields.reviewed.on} onChange={(on) => onChange({ ...fields, reviewed: { on } })} />
      <Check label="Set notes" on={fields.notes.on} onChange={(on) => onChange({ ...fields, notes: { ...fields.notes, on } })}>
        <Input
          aria-label="Notes"
          value={fields.notes.value}
          placeholder="Notes to add"
          className="h-10"
          onChange={(e) => onChange({ ...fields, notes: { on: true, value: e.target.value } })}
        />
      </Check>
    </div>
  )
}

function SplitRows({
  parts,
  categories,
  onChange,
}: {
  parts: PartDraft[]
  categories: Category[]
  onChange: (parts: PartDraft[]) => void
}) {
  const set = (index: number, patch: Partial<PartDraft>) =>
    onChange(parts.map((p, i) => (i === index ? { ...p, ...patch } : p)))
  const last = parts.length - 1
  const total = partsTotal(parts)
  return (
    <div className="flex flex-col gap-2">
      {parts.map((part, i) => (
        <div key={part.key} className="flex flex-wrap items-center gap-2">
          {part.remainder ? (
            <span className="flex h-10 w-24 flex-none items-center text-sm text-muted-foreground">Remainder</span>
          ) : (
            <div className="flex items-center gap-1">
              <Input
                aria-label={`Part ${i + 1} percent`}
                inputMode="decimal"
                value={part.percent}
                className="h-10 w-20 flex-none"
                onChange={(e) => set(i, { percent: e.target.value })}
              />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
          )}
          <CategorySelect
            categories={categories}
            label={`Part ${i + 1} category`}
            value={part.category}
            onChange={(category) => set(i, { category })}
          />
          {i === last && (
            <label className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                aria-label="Last part takes the remainder"
                checked={part.remainder}
                onChange={(e) => set(i, { remainder: e.target.checked })}
                className="size-4 accent-primary"
              />
              remainder
            </label>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove part ${i + 1}`}
            disabled={parts.length <= 2}
            onClick={() => onChange(parts.filter((_, j) => j !== i))}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={parts.length >= MAX_PARTS}
          onClick={() =>
            // A new part goes before a remainder, which stays last.
            onChange(
              parts[last]?.remainder
                ? [...parts.slice(0, last), newPart(), parts[last]]
                : [...parts, newPart()],
            )
          }
        >
          <Plus aria-hidden /> Add part
        </Button>
        <span aria-live="polite" className="text-sm text-muted-foreground">
          Total {total}%
        </span>
      </div>
    </div>
  )
}

/** One sample transaction: when, who, how much, and what the rule would do to it. */
function PreviewRow({ t }: { t: PreviewSample }) {
  const notes =
    t.outcome === 'changes'
      ? t.changes.map(changeLabel)
      : [t.outcome === 'skipped' ? 'Skipped: reviewed or already split' : 'No change']
  return (
    <li className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate">
          <span className="text-muted-foreground tabular-nums">{shortDate(t.transaction_date)}</span> {t.merchant}
        </span>
        <span className="tabular-nums">{signedAmount(t)}</span>
      </div>
      {notes.map((note) => (
        <p key={note} className="text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </li>
  )
}

type PreviewState =
  | { status: 'loading'; last: Preview | null }
  | { status: 'ready'; preview: Preview }
  | { status: 'error' }

/** What the rule as entered would do, refreshed shortly after each change; shows nothing is saved. */
function PreviewBox({
  draft,
  ruleId,
}: {
  draft: RuleDraft
  ruleId?: number
}) {
  const [fetched, setFetched] = useState<PreviewState>({ status: 'loading', last: null })
  const payload = toPayload(draft)
  // The effect depends on the payload's content, not on its identity.
  const body = payload ? JSON.stringify(payload) : null

  useEffect(() => {
    if (body === null) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setFetched((cur) => ({ status: 'loading', last: cur.status === 'ready' ? cur.preview : null }))
      previewRule({ ...JSON.parse(body), rule_id: ruleId }, controller.signal)
        .then((preview) => setFetched({ status: 'ready', preview }))
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            console.error(error)
            setFetched({ status: 'error' })
          }
        })
    }, PREVIEW_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [body, ruleId])

  const incomplete = body === null
  const state = fetched
  const shown = incomplete ? null : state.status === 'ready' ? state.preview : state.status === 'loading' ? state.last : null
  return (
    <div aria-label="Preview" role="group" className="flex flex-col gap-2 rounded-lg border bg-muted px-3 py-3 text-sm">
      <p className="font-medium">Preview</p>
      {incomplete && (
        <p className="text-muted-foreground">The preview appears once the rule is complete.</p>
      )}
      {!incomplete && state.status === 'error' && <p role="status">The preview is unavailable. You can still save.</p>}
      {!incomplete && state.status === 'loading' && !shown && <p role="status">Checking…</p>}
      {shown && (
        <div aria-busy={state.status === 'loading'} className={cn('flex flex-col gap-1.5', state.status === 'loading' && 'opacity-60')}>
          {shown.matched === 0 ? (
            <p>No transactions match.</p>
          ) : (
            <>
              <p>{previewSummary(shown)}</p>
              <ul className="flex flex-col gap-2 pt-1">
                {shown.sample.map((t) => (
                  <PreviewRow key={t.id} t={t} />
                ))}
              </ul>
              {shown.matched > shown.sample.length && (
                <p className="text-muted-foreground">and {shown.matched - shown.sample.length} more</p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The form that edits a rule draft: name, conditions, what the rule does and a live preview.
 * The caller owns the draft and the buttons. `ruleId` names the rule being replaced, for the
 * preview only.
 */
export function RuleForm({
  draft,
  onChange,
  categories,
  accounts,
  tagSuggestions,
  ruleId,
}: {
  draft: RuleDraft
  onChange: (draft: RuleDraft) => void
  categories: Category[]
  accounts: string[]
  tagSuggestions: string[]
  ruleId?: number
}) {
  const nameId = useId()
  const listId = useId()
  const setCondition = (index: number, c: ConditionDraft) =>
    onChange({ ...draft, conditions: draft.conditions.map((x, i) => (i === index ? c : x)) })

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-sm font-medium">
          Name
        </label>
        <Input
          id={nameId}
          value={draft.name}
          maxLength={100}
          placeholder="e.g. Coffee shops"
          className="h-11 text-[15px]"
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
      </div>

      <Section title="When">
        <p className="-mt-1.5 text-xs text-muted-foreground">
          All of these must match the transaction as it first arrived.
        </p>
        {draft.conditions.map((c, i) => (
          <ConditionRow
            key={c.key}
            condition={c}
            accounts={accounts}
            listId={`${listId}-${c.key}`}
            canRemove={draft.conditions.length > 1}
            onChange={(next) => setCondition(i, next)}
            onRemove={() => onChange({ ...draft, conditions: draft.conditions.filter((_, j) => j !== i) })}
          />
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={draft.conditions.length >= MAX_CONDITIONS}
            onClick={() => onChange({ ...draft, conditions: [...draft.conditions, newCondition()] })}
          >
            <Plus aria-hidden /> Add condition
          </Button>
        </div>
      </Section>

      <Section title="Then">
        <div role="group" aria-label="What the rule does" className="grid grid-cols-2 rounded-lg border p-0.5">
          {(['fields', 'split'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={draft.mode === mode}
              onClick={() => onChange({ ...draft, mode })}
              className={cn(
                'rounded-md px-3 py-1.5 text-center text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                draft.mode === mode ? 'bg-accent font-medium' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {mode === 'fields' ? 'Set fields' : 'Split'}
            </button>
          ))}
        </div>
        {draft.mode === 'fields' ? (
          <FieldRows
            fields={draft.fields}
            categories={categories}
            tagSuggestions={tagSuggestions}
            onChange={(fields) => onChange({ ...draft, fields })}
          />
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Splits each matching transaction once. Transactions you edited or reviewed are left alone.
            </p>
            <SplitRows parts={draft.parts} categories={categories} onChange={(parts) => onChange({ ...draft, parts })} />
          </>
        )}
      </Section>

      <PreviewBox draft={draft} ruleId={ruleId} />
    </div>
  )
}
