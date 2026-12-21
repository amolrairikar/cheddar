import { useEffect, useMemo, useState } from 'react'
import { Repeat } from 'lucide-react'
import { useDraft, validDate } from '@/components/panel-draft'
import { Field } from '@/components/panel-fields'
import { Input } from '@/components/ui/input'
import { formatCents } from '@/lib/format'
import {
  DEFAULT_RULE,
  NTHS,
  PRESETS,
  UNITS,
  WEEKDAYS,
  cap,
  formatShortDate,
  nextOccurrences,
  ruleOf,
  ruleSummary,
  type EndType,
  type Frequency,
  type Nth,
  type RecurrenceRule,
  type Unit,
  type Weekday,
} from '@/lib/recurring'
import {
  amountInputText,
  direction,
  fetchTransactionsForMerchant,
  parseAmount,
  type Transaction,
  type TransactionPatch,
} from '@/lib/transactions'
import { cn } from '@/lib/utils'

const MAX_ROWS = 12
const DEFAULT_INTERVAL = { every: 3, unit: 'weeks' as Unit }
const DEFAULT_NTH = { nth: 4 as Nth, weekday: 'thursday' as Weekday }

type PastLabel = 'This transaction' | 'Recurring' | 'Different amount' | 'Unlinked'

const selectClass =
  'h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T | null
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-full border px-3 py-1 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            value === o.value
              ? 'border-cheddar-line bg-cheddar-tint font-medium'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const blurOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
  if (e.key === 'Enter') e.currentTarget.blur()
}

/** A whole-number input that saves on blur or Enter when it is in range. */
function WholeNumber({
  id,
  label,
  stored,
  min,
  max,
  onCommit,
}: {
  id: string
  label: string
  stored: number
  min: number
  max: number
  onCommit: (n: number) => Promise<boolean>
}) {
  const draft = useDraft(String(stored))
  const commit = () => {
    const text = draft.text.trim()
    const n = Number(text)
    if (!/^\d+$/.test(text) || n < min || n > max) {
      return draft.setError(`Enter a whole number from ${min} to ${max}`)
    }
    if (n !== stored) void onCommit(n).then((ok) => !ok && draft.setText(String(stored)))
  }
  return (
    <Field label={label} htmlFor={id} error={draft.error}>
      <Input
        id={id}
        inputMode="numeric"
        className="w-20"
        value={draft.text}
        aria-invalid={draft.error ? true : undefined}
        onChange={(e) => {
          draft.setText(e.target.value)
          draft.setError(null)
        }}
        onBlur={commit}
        onKeyDown={blurOnEnter}
      />
    </Field>
  )
}

function PastList({
  t,
  holderId,
  rows,
  failed,
  onUnlink,
}: {
  t: Transaction
  holderId: number
  rows: { item: Transaction; label: PastLabel }[] | null
  failed: boolean
  onUnlink: (id: number) => void
}) {
  if (failed) return <p className="text-xs text-muted-foreground">Past transactions could not be loaded.</p>
  if (rows === null) return <p className="text-xs text-muted-foreground">Loading past transactions…</p>
  const linked = rows.filter((r) => r.label === 'Recurring').length
  const shown = rows.slice(0, MAX_ROWS)
  return (
    <div className="flex flex-col gap-1.5">
      <h4 className="text-xs font-medium text-muted-foreground">
        {linked === 0
          ? 'No past transactions match yet'
          : `Marks ${linked} past ${linked === 1 ? 'transaction' : 'transactions'} as recurring`}
      </h4>
      <ul className="flex flex-col divide-y rounded-lg border text-sm">
        {shown.map(({ item, label }) => (
          <li key={item.id} className="flex items-center gap-2 px-2.5 py-1.5">
            <span className="w-24 shrink-0 whitespace-nowrap text-muted-foreground">{formatShortDate(item.transaction_date)}</span>
            <span className="flex-1 tabular-nums">{formatCents(Math.abs(Number(item.amount)))}</span>
            <span
              className={cn(
                'text-xs',
                label === 'Recurring' ? 'font-medium' : 'text-muted-foreground',
              )}
            >
              {label}
            </span>
            {label === 'Recurring' && item.id !== t.id && item.recurring_transaction_id === holderId && (
              <button
                type="button"
                aria-label={`Unlink ${formatShortDate(item.transaction_date)}`}
                onClick={() => onUnlink(item.id)}
                className="rounded px-1.5 text-xs font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Unlink
              </button>
            )}
          </li>
        ))}
      </ul>
      {rows.length > MAX_ROWS && (
        <p className="text-xs text-muted-foreground">and {rows.length - MAX_ROWS} more</p>
      )}
    </div>
  )
}

/**
 * The Recurring section of the detail panel. Controls save as they are used through `onPatch`,
 * and the past-transactions list is read for the merchant and reloaded after every change.
 */
export function RecurrenceSection({
  transaction: t,
  pending,
  onPatch,
  onUnlinkOther,
  loadPast = fetchTransactionsForMerchant,
}: {
  transaction: Transaction
  pending: boolean
  /** Save a change; resolves false when it failed. `message` replaces the default toast (null for none). */
  onPatch: (patch: TransactionPatch, message?: string | null) => Promise<boolean>
  /** Unlink another transaction; resolves to its updated item, or null when it failed. */
  onUnlinkOther: (id: number) => Promise<Transaction | null>
  loadPast?: (merchant: string, signal?: AbortSignal) => Promise<Transaction[]>
}) {
  const rule = t.recurrence ? ruleOf(t.recurrence) : null
  const holderId = t.recurrence ? t.id : t.recurring_transaction_id
  const dir = direction(t)

  const [past, setPast] = useState<Transaction[] | null>(null)
  const [pastFailed, setPastFailed] = useState(false)
  const signature = JSON.stringify([t.merchant, t.amount, t.transaction_type, t.recurrence, t.recurring_transaction_id])
  useEffect(() => {
    if (!t.recurrence) return
    const controller = new AbortController()
    loadPast(t.merchant, controller.signal)
      .then((items) => {
        setPast(items)
        setPastFailed(false)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setPastFailed(true)
        }
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  const rows = useMemo(() => {
    if (past === null || !t.recurrence) return null
    const r = t.recurrence
    const merchant = t.merchant.toLowerCase()
    return past
      .filter((x) => x.merchant.toLowerCase() === merchant && direction(x) === dir)
      .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.id - a.id)
      .map((item) => {
        let label: PastLabel
        if (item.id === t.id) label = 'This transaction'
        else if (item.recurring_transaction_id === t.id) label = 'Recurring'
        else if (r.amount !== null && Math.abs(Number(item.amount)) !== Number(r.amount)) label = 'Different amount'
        else label = 'Unlinked'
        return { item, label }
      })
  }, [past, t, dir])

  const change = (changes: Partial<RecurrenceRule>) =>
    rule ? onPatch({ recurrence: { ...rule, ...changes } }) : Promise.resolve(false)

  const unlinkOther = async (id: number) => {
    const updated = await onUnlinkOther(id)
    if (updated) setPast((cur) => cur && cur.map((x) => (x.id === id ? updated : x)))
  }

  const turnOff = () => {
    const n = rows?.filter((r) => r.label === 'Recurring' && r.item.id !== t.id).length ?? 0
    const message =
      n === 0 ? 'Recurring turned off' : `Recurring turned off; ${n} ${n === 1 ? 'transaction' : 'transactions'} unlinked`
    void onPatch({ recurrence: null }, message)
  }

  // A member of another recurring transaction.
  if (!t.recurrence && t.recurring_transaction_id !== null) {
    return (
      <section aria-label="Recurring" className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3 text-sm">
        <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Repeat aria-hidden className="size-3.5" /> Recurring
        </h3>
        <p>This transaction is part of a recurring transaction.</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={pending}
            onClick={() => void onPatch({ recurring_transaction_id: null }, null)}
            className="rounded-md border px-2.5 py-1 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Unlink
          </button>
          <a
            href={`#transactions?open=${t.recurring_transaction_id}`}
            className="text-sm font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            View recurring transaction
          </a>
        </div>
      </section>
    )
  }

  const on = rule !== null
  const nexts = rule && t.recurrence ? nextOccurrences(rule, t.recurrence.anchor_date, 3) : []
  const custom = rule?.frequency === 'custom'
  const exact = rule?.amount != null

  return (
    <section aria-label="Recurring" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id="recurring-switch-label" className="text-sm font-medium">
            Recurring
          </h3>
          <p className="text-xs text-muted-foreground">Track bills, subscriptions and paychecks</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="recurring-switch-label"
          disabled={pending}
          onClick={() => (on ? turnOff() : void onPatch({ recurrence: DEFAULT_RULE }))}
          className={cn(
            'relative h-6 w-11 shrink-0 rounded-full border outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
            on ? 'border-cheddar-line bg-cheddar' : 'bg-muted',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'absolute top-0.5 size-4.5 rounded-full bg-white shadow transition-all',
              on ? 'left-5.5' : 'left-0.5',
            )}
          />
        </button>
      </div>

      {rule && t.recurrence && (
        <div className="flex flex-col gap-3 rounded-lg border p-3">
          <Field label="Repeats">
            <Choice<Frequency>
              label="Repeats"
              value={rule.frequency}
              options={[...PRESETS, { value: 'custom', label: 'Custom…' }]}
              onChange={(frequency) => {
                if (frequency === rule.frequency) return
                void change(
                  frequency === 'custom'
                    ? { frequency, interval: DEFAULT_INTERVAL, nth_weekday: null }
                    : { frequency, interval: null, nth_weekday: null },
                )
              }}
            />
          </Field>

          {custom && (
            <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-2.5">
              <Choice<'interval' | 'nth'>
                label="Custom schedule"
                value={rule.interval ? 'interval' : 'nth'}
                options={[
                  { value: 'interval', label: 'Every N units' },
                  { value: 'nth', label: 'Day of the month' },
                ]}
                onChange={(mode) => {
                  if (mode === 'interval' && !rule.interval) {
                    void change({ interval: DEFAULT_INTERVAL, nth_weekday: null })
                  } else if (mode === 'nth' && !rule.nth_weekday) {
                    void change({ interval: null, nth_weekday: DEFAULT_NTH })
                  }
                }}
              />
              {rule.interval && (
                <div className="flex items-start gap-2">
                  <WholeNumber
                    id="rec-every"
                    label="Every"
                    stored={rule.interval.every}
                    min={1}
                    max={99}
                    onCommit={(every) => change({ interval: { ...rule.interval!, every } })}
                  />
                  <Field label="Unit" htmlFor="rec-unit">
                    <select
                      id="rec-unit"
                      className={selectClass}
                      value={rule.interval.unit}
                      onChange={(e) => void change({ interval: { ...rule.interval!, unit: e.target.value as Unit } })}
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
              {rule.nth_weekday && (
                <div className="flex items-start gap-2">
                  <Field label="Which" htmlFor="rec-nth">
                    <select
                      id="rec-nth"
                      className={selectClass}
                      value={rule.nth_weekday.nth}
                      onChange={(e) =>
                        void change({ nth_weekday: { ...rule.nth_weekday!, nth: Number(e.target.value) as Nth } })
                      }
                    >
                      {NTHS.map((n) => (
                        <option key={n.value} value={n.value}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Weekday" htmlFor="rec-weekday">
                    <select
                      id="rec-weekday"
                      className={selectClass}
                      value={rule.nth_weekday.weekday}
                      onChange={(e) =>
                        void change({ nth_weekday: { ...rule.nth_weekday!, weekday: e.target.value as Weekday } })
                      }
                    >
                      {WEEKDAYS.map((w) => (
                        <option key={w} value={w}>
                          {cap(w)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
            </div>
          )}

          <Field label="Ends">
            <Choice<EndType>
              label="Ends"
              value={rule.end.type}
              options={[
                { value: 'never', label: 'Never' },
                { value: 'on_date', label: 'On date' },
                { value: 'after_count', label: 'After N' },
              ]}
              onChange={(type) => {
                if (type === rule.end.type) return
                if (type === 'never') void change({ end: { type } })
                else if (type === 'on_date') void change({ end: { type, date: nexts[nexts.length - 1] ?? t.transaction_date } })
                else void change({ end: { type, count: 12 } })
              }}
            />
          </Field>
          {rule.end.type === 'on_date' && (
            <EndDate stored={rule.end.date ?? ''} onCommit={(date) => change({ end: { type: 'on_date', date } })} />
          )}
          {rule.end.type === 'after_count' && (
            <WholeNumber
              id="rec-count"
              label="Number of occurrences"
              stored={rule.end.count ?? 12}
              min={2}
              max={999}
              onCommit={(count) => change({ end: { type: 'after_count', count } })}
            />
          )}

          <Field label="Amount">
            <Choice<'any' | 'exact'>
              label="Amount"
              value={exact ? 'exact' : 'any'}
              options={[
                { value: 'any', label: 'Any amount' },
                { value: 'exact', label: 'Exact amount' },
              ]}
              onChange={(mode) => {
                if (mode === 'exact' && !exact) void change({ amount: amountInputText(t) })
                else if (mode === 'any' && exact) void change({ amount: null })
              }}
            />
          </Field>
          {exact && <ExactAmount stored={rule.amount!} onCommit={(amount) => change({ amount })} />}

          <div className="flex flex-col gap-1 text-sm">
            <p className="font-medium">{ruleSummary(rule, t.recurrence.anchor_date)}</p>
            <p className="text-xs text-muted-foreground">
              Next occurrences:{' '}
              {nexts.length > 0 ? nexts.map((d) => formatShortDate(d, false)).join(' · ') : 'No more occurrences'}
            </p>
          </div>

          <PastList t={t} holderId={holderId!} rows={rows} failed={pastFailed} onUnlink={(id) => void unlinkOther(id)} />
        </div>
      )}
    </section>
  )
}

function EndDate({ stored, onCommit }: { stored: string; onCommit: (date: string) => Promise<boolean> }) {
  const draft = useDraft(stored)
  const commit = () => {
    if (!validDate(draft.text)) return draft.setError('Enter a valid date')
    if (draft.text !== stored) void onCommit(draft.text).then((ok) => !ok && draft.setText(stored))
  }
  return (
    <Field label="End date" htmlFor="rec-end-date" error={draft.error}>
      <Input
        id="rec-end-date"
        type="date"
        value={draft.text}
        aria-invalid={draft.error ? true : undefined}
        onChange={(e) => {
          draft.setText(e.target.value)
          draft.setError(null)
        }}
        onBlur={commit}
        onKeyDown={blurOnEnter}
      />
    </Field>
  )
}

function ExactAmount({ stored, onCommit }: { stored: string; onCommit: (amount: string) => Promise<boolean> }) {
  const draft = useDraft(stored)
  const commit = () => {
    const parsed = parseAmount(draft.text)
    if (parsed === null || Number(parsed) <= 0) return draft.setError('Enter an amount greater than zero')
    if (Number(parsed) !== Number(stored)) void onCommit(parsed).then((ok) => !ok && draft.setText(stored))
  }
  return (
    <Field label="Exact amount" htmlFor="rec-amount" error={draft.error}>
      <div className="flex items-center gap-1.5">
        <span aria-hidden className="text-muted-foreground">
          $
        </span>
        <Input
          id="rec-amount"
          inputMode="decimal"
          className="w-32"
          value={draft.text}
          aria-invalid={draft.error ? true : undefined}
          onChange={(e) => {
            draft.setText(e.target.value)
            draft.setError(null)
          }}
          onBlur={commit}
          onKeyDown={blurOnEnter}
        />
      </div>
    </Field>
  )
}
