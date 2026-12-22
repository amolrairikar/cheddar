import { useRef, useState, type ReactNode } from 'react'
import { Check, Plus, RotateCcw, Split, Trash2, WandSparkles, X } from 'lucide-react'
import { CategoryPicker } from '@/components/CategoryPicker'
import { TagEditor } from '@/components/TagEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDraft, validDate } from '@/components/panel-draft'
import { Field } from '@/components/panel-fields'
import { CreateRuleView } from '@/components/CreateRuleView'
import { RecurrenceSection } from '@/components/RecurrenceSection'
import { Textarea } from '@/components/ui/textarea'
import { formatCents } from '@/lib/format'
import { appliedParts, editedFields, fieldsText } from '@/lib/rules'
import {
  MAX_SPLIT_PARTS,
  RESTORE_ORIGINAL,
  accountName,
  allocation,
  amountInputText,
  amountToCents,
  categoriesFor,
  centsToText,
  direction,
  formatSigned,
  isMoneyIn,
  isRefund,
  isEdited,
  parseAmount,
  storedAmount,
  type Category,
  type CategoryGroup,
  type Direction,
  groupOf,
  type NewTransaction,
  signedCents,
  splitEvenly,
  type SplitPartInput,
  type Transaction,
  type TransactionPatch,
} from '@/lib/transactions'
import { cn } from '@/lib/utils'

function TypeToggle({ value, onChange }: { value: Direction; onChange: (d: Direction) => void }) {
  return (
    <div role="group" aria-label="Type" className="grid grid-cols-2 rounded-lg border p-0.5">
      {(['expense', 'income'] as const).map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={value === d}
          onClick={() => onChange(d)}
          className={cn(
            'rounded-md px-3 py-1 text-center text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            value === d ? 'bg-accent font-medium' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {d === 'expense' ? 'Expense' : 'Income'}
        </button>
      ))}
    </div>
  )
}

function PanelShell({
  title,
  heading,
  onClose,
  closeLabel = 'Close panel',
  children,
}: {
  title: string
  heading: ReactNode
  onClose: () => void
  closeLabel?: string
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-5 p-4"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return
        // Escape inside a select or popover only closes that.
        if ((e.target as HTMLElement).closest('[data-slot=select-content],[data-slot=popover-content]')) return
        onClose()
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">{heading}</div>
        <Button variant="ghost" size="icon-sm" aria-label={closeLabel} onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      {children}
    </section>
  )
}

interface Shared {
  categories: Category[]
  tagSuggestions: string[]
  onNewCategory: (name: string, group: CategoryGroup) => Promise<string | null>
  onClose: () => void
}

export function EditPanel({
  transaction: t,
  pending,
  onPatch,
  onToggleReview,
  onDelete,
  onSplit,
  onUnlinkOther,
  onRuleCreated,
  loadPast,
  categories,
  tagSuggestions,
  onNewCategory,
  onClose,
}: Shared & {
  transaction: Transaction
  pending: boolean
  onPatch: (patch: TransactionPatch, message?: string | null) => Promise<boolean>
  onToggleReview: () => void
  onDelete: () => void
  onSplit: (parts: SplitPartInput[]) => Promise<boolean>
  /** Unlink another transaction from this one's recurring transaction. */
  onUnlinkOther?: (id: number) => Promise<Transaction | null>
  /** Called after a rule was made from this transaction, so the page can load the transactions again. */
  onRuleCreated?: () => void
  loadPast?: (merchant: string, signal?: AbortSignal) => Promise<Transaction[]>
}) {
  const [splitting, setSplitting] = useState(false)
  const [makingRule, setMakingRule] = useState(false)
  const dir = direction(t)
  const merchant = useDraft(t.merchant)
  const amount = useDraft(amountInputText(t))
  const date = useDraft(t.transaction_date)
  const notes = useDraft(t.notes ?? '')

  const blurOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur()
  }

  const commitMerchant = () => {
    const value = merchant.text.trim()
    if (!value) return merchant.setError('Enter a merchant')
    if (value !== t.merchant) void onPatch({ merchant: value }).then((ok) => !ok && merchant.setText(t.merchant))
  }
  const commitAmount = () => {
    const parsed = parseAmount(amount.text)
    if (parsed === null) return amount.setError('Enter an amount, such as 12.50')
    if (Number(parsed) !== Math.abs(Number(t.amount))) {
      void onPatch({ amount: storedAmount(parsed, dir, isRefund(t)) }).then((ok) => !ok && amount.setText(amountInputText(t)))
    }
  }
  const commitDate = () => {
    if (!validDate(date.text)) return date.setError('Enter a valid date')
    if (date.text !== t.transaction_date) {
      void onPatch({ transaction_date: date.text }).then((ok) => !ok && date.setText(t.transaction_date))
    }
  }
  const commitNotes = () => {
    const value = notes.text.trim()
    if (value !== (t.notes ?? '')) void onPatch({ notes: value || null }).then((ok) => !ok && notes.setText(t.notes ?? ''))
  }

  const originalDir = Number(t.original_amount) < 0 ? '−' : '+'

  if (splitting) {
    return (
      <SplitView
        transaction={t}
        categories={categories}
        tagSuggestions={tagSuggestions}
        onNewCategory={onNewCategory}
        onClose={() => setSplitting(false)}
        onSplit={async (parts) => {
          const ok = await onSplit(parts)
          if (ok) setSplitting(false)
          return ok
        }}
      />
    )
  }

  if (makingRule) {
    return (
      <CreateRuleView
        transaction={t}
        categories={categories}
        tagSuggestions={tagSuggestions}
        onBack={() => setMakingRule(false)}
        onClose={onClose}
        onCreated={() => onRuleCreated?.()}
      />
    )
  }

  const edited = editedFields(t)

  return (
    <PanelShell
      title="Transaction details"
      onClose={onClose}
      heading={
        <>
          <h2 className="truncate text-lg font-semibold">{t.merchant}</h2>
          <div className="flex items-center gap-2 text-sm">
            <span className={cn('font-medium tabular-nums', isMoneyIn(t) ? 'text-gain' : 'text-loss')}>{formatSigned(t)}</span>
            <span className="text-muted-foreground">·</span>
            <span className="inline-flex items-center gap-1">
              {t.reviewed ? (
                <>
                  <Check aria-hidden className="size-3.5 text-gain" /> Reviewed
                </>
              ) : (
                <>
                  <span aria-hidden className="size-3 rounded-full border-2 border-cheddar-line" /> Needs review
                </>
              )}
            </span>
          </div>
        </>
      }
    >
      {t.applied_rules.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg bg-muted/60 p-3 text-sm">
          {t.applied_rules.map((rule) => {
            const { prefix, suffix } = appliedParts(rule)
            return (
              <p key={rule.id}>
                {prefix}
                <a href="#settings/rules" className="font-medium underline underline-offset-2">
                  “{rule.name}”
                </a>
                {suffix}
              </p>
            )
          })}
        </div>
      )}
      <Field label="Merchant" htmlFor="tx-merchant" error={merchant.error}>
        <Input
          id="tx-merchant"
          value={merchant.text}
          aria-invalid={merchant.error ? true : undefined}
          onChange={(e) => {
            merchant.setText(e.target.value)
            merchant.setError(null)
          }}
          onBlur={commitMerchant}
          onKeyDown={blurOnEnter}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount" htmlFor="tx-amount" error={amount.error}>
          <Input
            id="tx-amount"
            inputMode="decimal"
            value={amount.text}
            aria-invalid={amount.error ? true : undefined}
            onChange={(e) => {
              amount.setText(e.target.value)
              amount.setError(null)
            }}
            onBlur={commitAmount}
            onKeyDown={blurOnEnter}
          />
        </Field>
        <Field label="Date" htmlFor="tx-date" error={date.error}>
          <Input
            id="tx-date"
            type="date"
            value={date.text}
            aria-invalid={date.error ? true : undefined}
            onChange={(e) => {
              date.setText(e.target.value)
              date.setError(null)
            }}
            onBlur={commitDate}
            onKeyDown={blurOnEnter}
          />
        </Field>
      </div>
      <Field label="Type">
        <TypeToggle
          value={dir}
          onChange={(next) => {
            if (next !== dir) void onPatch({ transaction_type: next === 'income' ? 'Income' : 'Expense' })
          }}
        />
      </Field>
      <Field label="Category">
        <CategoryPicker
          categories={categoriesFor(categories, dir, t.category)}
          value={t.category}
          onChange={(category) => void onPatch({ category })}
          onNew={(name) => onNewCategory(name, groupOf(dir))}
        />
      </Field>
      <Field label="Tags">
        <TagEditor tags={t.tags} suggestions={tagSuggestions} onChange={(tags) => void onPatch({ tags })} />
      </Field>
      <RecurrenceSection
        transaction={t}
        pending={pending}
        onPatch={onPatch}
        onUnlinkOther={onUnlinkOther ?? (async () => null)}
        loadPast={loadPast}
      />
      <Field label="Notes" htmlFor="tx-notes">
        <Textarea
          id="tx-notes"
          rows={3}
          value={notes.text}
          maxLength={2000}
          onChange={(e) => notes.setText(e.target.value)}
          onBlur={commitNotes}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.blur()
          }}
        />
      </Field>
      <div className="rounded-lg bg-muted/60 p-3 text-sm">
        <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Source</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Account</dt>
          <dd>{accountName(t)}</dd>
          <dt className="text-muted-foreground">Merchant</dt>
          <dd>{t.manual ? 'Added manually' : t.original_merchant}</dd>
          <dt className="text-muted-foreground">Amount</dt>
          <dd className="tabular-nums">
            {originalDir}
            {formatCents(Math.abs(Number(t.original_amount)))}
          </dd>
        </dl>
        {isEdited(t) && (
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void onPatch(RESTORE_ORIGINAL)}>
            <RotateCcw aria-hidden />
            Restore original
          </Button>
        )}
      </div>
      {edited.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">
          <p>You changed {fieldsText(edited)} on this transaction.</p>
          <Button size="sm" className="flex-none" onClick={() => setMakingRule(true)}>
            <WandSparkles aria-hidden />
            Create rule
          </Button>
        </div>
      )}
      <Button variant="outline" onClick={() => setSplitting(true)}>
        <Split aria-hidden />
        Split transaction
      </Button>
      <div className="flex items-center gap-2">
        <Button onClick={onToggleReview} disabled={pending} className="flex-1">
          {t.reviewed ? 'Reopen' : 'Mark reviewed'}
        </Button>
        <Button variant="destructive" onClick={onDelete}>
          <Trash2 aria-hidden />
          Delete
        </Button>
      </div>
    </PanelShell>
  )
}

interface PartState {
  key: number
  merchant: string
  amount: string
  date: string
  type: Direction
  category: string | null
  tags: string[]
  notes: string
}

/** Expense parts of a refund are positive like the refund itself; otherwise they are negative. */
const partSign = (type: Direction, refund: boolean) => (type === 'income' || refund ? 1 : -1)

function partErrors(p: PartState) {
  const cents = amountToCents(p.amount)
  return {
    merchant: p.merchant.trim() ? null : 'Enter a merchant',
    amount: cents !== null && cents > 0 ? null : 'Enter an amount greater than zero',
    date: validDate(p.date) ? null : 'Enter a valid date',
  }
}

/**
 * Split one transaction into several. The first part updates the transaction; the others become
 * new transactions. Nothing is saved until the parts add up to the transaction's amount.
 */
function SplitView({
  transaction: t,
  onSplit,
  categories,
  tagSuggestions,
  onNewCategory,
  onClose,
}: Shared & {
  transaction: Transaction
  onSplit: (parts: SplitPartInput[]) => Promise<boolean>
}) {
  const dir = direction(t)
  const total = signedCents(t)
  const refund = isRefund(t)
  const partCents = (p: PartState) => partSign(p.type, refund) * (amountToCents(p.amount) ?? 0)
  const nextKey = useRef(2)
  const [busy, setBusy] = useState(false)
  const [parts, setParts] = useState<PartState[]>(() =>
    splitEvenly(Math.abs(total), 2).map((cents, i) => ({
      key: i,
      merchant: t.merchant,
      amount: centsToText(cents),
      date: t.transaction_date,
      type: dir,
      category: t.category,
      tags: i === 0 ? t.tags : [],
      notes: i === 0 ? (t.notes ?? '') : '',
    })),
  )

  const { remainder, state } = allocation(total, parts.map(partCents))
  const assigned = parts.reduce((sum, p) => sum + partCents(p), 0)
  const progress = total === 0 ? 0 : Math.min(100, Math.max(0, ((assigned * Math.sign(total)) / Math.abs(total)) * 100))
  const errors = parts.map(partErrors)
  const valid = state === 'balanced' && errors.every((e) => !e.merchant && !e.amount && !e.date)

  const update = (key: number, patch: Partial<PartState>) =>
    setParts((cur) => cur.map((p) => (p.key === key ? { ...p, ...patch } : p)))

  const splitAmountEvenly = () => {
    const shares = splitEvenly(Math.abs(total), parts.length)
    setParts((cur) => cur.map((p, i) => ({ ...p, amount: centsToText(shares[i]) })))
  }
  const addPart = () =>
    setParts((cur) => [
      ...cur,
      {
        key: nextKey.current++,
        merchant: t.merchant,
        amount: state === 'left' ? centsToText(Math.abs(remainder)) : '',
        date: t.transaction_date,
        type: dir,
        category: t.category,
        tags: [],
        notes: '',
      },
    ])
  /** The amount this part would have if it took the unassigned remainder, or null if not > 0. */
  const withRemainder = (p: PartState) => {
    if (state !== 'left') return null
    const cents = (partCents(p) + remainder) * partSign(p.type, refund)
    return cents > 0 ? centsToText(cents) : null
  }

  const submit = async () => {
    if (!valid || busy) return
    setBusy(true)
    await onSplit(
      parts.map((p) => ({
        merchant: p.merchant.trim(),
        amount: storedAmount(parseAmount(p.amount) ?? '0', p.type, refund),
        transaction_type: p.type === 'income' ? 'Income' : 'Expense',
        transaction_date: p.date,
        category: p.category,
        tags: p.tags,
        notes: p.notes.trim() || null,
      })),
    )
    setBusy(false)
  }

  const statusText =
    state === 'balanced'
      ? 'Fully assigned'
      : `${formatCents(Math.abs(remainder) / 100)} ${state === 'left' ? 'left' : 'over'}`

  return (
    <PanelShell
      title="Split transaction"
      onClose={onClose}
      closeLabel="Cancel split"
      heading={
        <h2 className="text-lg font-semibold">Split transaction</h2>
      }
    >
      <div className="flex flex-col gap-2 rounded-lg bg-muted p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span>
            Assigned <b className="tabular-nums">{formatCents(Math.abs(assigned) / 100)}</b> of{' '}
            <span className="tabular-nums">{formatCents(Math.abs(total) / 100)}</span>
          </span>
          <span
            role="status"
            className={cn(
              'rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
              state === 'balanced' && 'bg-gain/10 text-gain',
              state === 'left' && 'bg-accent text-foreground',
              state === 'over' && 'bg-loss/10 text-loss',
            )}
          >
            {statusText}
          </span>
        </div>
        <div role="progressbar" aria-label="Assigned" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} className="h-2 overflow-hidden rounded-full bg-border">
          <div
            className={cn('h-full rounded-full', state === 'over' ? 'bg-loss' : state === 'balanced' ? 'bg-gain' : 'bg-primary')}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={splitAmountEvenly}>
            Split evenly
          </Button>
          <Button variant="outline" size="sm" disabled={parts.length >= MAX_SPLIT_PARTS} onClick={addPart}>
            <Plus aria-hidden />
            Add part
          </Button>
        </div>
      </div>
      {parts.map((p, i) => {
        const id = `split-${p.key}`
        const error = errors[i]
        const fill = withRemainder(p)
        return (
          <section key={p.key} role="group" aria-label={`Part ${i + 1}`} className="flex flex-col gap-4 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Part {i + 1}{' '}
                <span className="font-normal text-muted-foreground">
                  · {i === 0 ? 'updates this transaction' : 'new transaction'}
                </span>
              </h3>
              {i > 0 && parts.length > 2 && (
                <Button
                  variant="destructive"
                  size="sm"
                  aria-label={`Remove part ${i + 1}`}
                  onClick={() => setParts((cur) => cur.filter((x) => x.key !== p.key))}
                >
                  Remove
                </Button>
              )}
            </div>
            <Field label="Merchant" htmlFor={`${id}-merchant`} error={error.merchant}>
              <Input
                id={`${id}-merchant`}
                value={p.merchant}
                aria-invalid={error.merchant ? true : undefined}
                onChange={(e) => update(p.key, { merchant: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount" htmlFor={`${id}-amount`} error={error.amount}>
                <Input
                  id={`${id}-amount`}
                  inputMode="decimal"
                  value={p.amount}
                  aria-invalid={error.amount ? true : undefined}
                  onChange={(e) => update(p.key, { amount: e.target.value })}
                />
              </Field>
              <Field label="Date" htmlFor={`${id}-date`} error={error.date}>
                <Input
                  id={`${id}-date`}
                  type="date"
                  value={p.date}
                  aria-invalid={error.date ? true : undefined}
                  onChange={(e) => update(p.key, { date: e.target.value })}
                />
              </Field>
            </div>
            {fill && (
              <Button
                variant="link"
                size="sm"
                className="-mt-2 h-auto justify-start p-0 text-muted-foreground"
                onClick={() => update(p.key, { amount: fill })}
              >
                Assign remaining {formatCents(Math.abs(remainder) / 100)} here
              </Button>
            )}
            <Field label="Type">
              <TypeToggle value={p.type} onChange={(type) => update(p.key, { type })} />
            </Field>
            <Field label="Category">
              <CategoryPicker
                categories={categoriesFor(categories, p.type, p.category)}
                value={p.category}
                onChange={(category) => update(p.key, { category })}
                onNew={(name) => onNewCategory(name, groupOf(p.type))}
              />
            </Field>
            <Field label="Tags">
              <TagEditor tags={p.tags} suggestions={tagSuggestions} onChange={(tags) => update(p.key, { tags })} />
            </Field>
            <Field label="Notes" htmlFor={`${id}-notes`}>
              <Textarea
                id={`${id}-notes`}
                rows={2}
                value={p.notes}
                maxLength={2000}
                onChange={(e) => update(p.key, { notes: e.target.value })}
              />
            </Field>
          </section>
        )
      })}
      <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t bg-background px-4 py-3">
        <Button className="flex-1" disabled={!valid || busy} onClick={() => void submit()}>
          Split into {parts.length} transactions
        </Button>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </PanelShell>
  )
}

export function AddPanel({
  today,
  accounts,
  onCreate,
  categories,
  tagSuggestions,
  onNewCategory,
  onClose,
}: Shared & {
  today: string
  accounts: { value: string; label: string }[]
  onCreate: (input: NewTransaction) => Promise<boolean>
}) {
  const [merchant, setMerchant] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  const [type, setType] = useState<Direction>('expense')
  const [account, setAccount] = useState(accounts[0]?.value ?? '')
  const [category, setCategory] = useState<string | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const next: Record<string, string> = {}
    const parsed = parseAmount(amount)
    if (!merchant.trim()) next.merchant = 'Enter a merchant'
    if (parsed === null || Number(parsed) <= 0) next.amount = 'Enter an amount greater than zero'
    if (!validDate(date)) next.date = 'Enter a valid date'
    if (!account.trim()) next.account = 'Enter an account'
    setErrors(next)
    if (Object.keys(next).length > 0 || parsed === null) return
    setBusy(true)
    await onCreate({
      merchant: merchant.trim(),
      amount: storedAmount(parsed, type),
      transaction_type: type === 'income' ? 'Income' : 'Expense',
      transaction_date: date,
      account: account.trim(),
      category,
      tags,
      notes: notes.trim() || null,
    })
    setBusy(false)
  }

  return (
    <PanelShell title="Add transaction" onClose={onClose} heading={<h2 className="text-lg font-semibold">Add transaction</h2>}>
      <Field label="Merchant" htmlFor="add-merchant" error={errors.merchant}>
        <Input id="add-merchant" autoFocus value={merchant} aria-invalid={errors.merchant ? true : undefined} onChange={(e) => setMerchant(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount" htmlFor="add-amount" error={errors.amount}>
          <Input id="add-amount" inputMode="decimal" value={amount} aria-invalid={errors.amount ? true : undefined} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Date" htmlFor="add-date" error={errors.date}>
          <Input id="add-date" type="date" value={date} aria-invalid={errors.date ? true : undefined} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Type">
        <TypeToggle value={type} onChange={setType} />
      </Field>
      <Field label="Account" htmlFor="add-account" error={errors.account}>
        <Input id="add-account" list="add-accounts" value={account} aria-invalid={errors.account ? true : undefined} onChange={(e) => setAccount(e.target.value)} />
        <datalist id="add-accounts">
          {accounts.map((a) => (
            <option key={a.value} value={a.value} label={a.label} />
          ))}
        </datalist>
      </Field>
      <Field label="Category">
        <CategoryPicker
          categories={categoriesFor(categories, type, category)}
          value={category}
          onChange={setCategory}
          onNew={(name) => onNewCategory(name, groupOf(type))}
        />
      </Field>
      <Field label="Tags">
        <TagEditor tags={tags} suggestions={tagSuggestions} onChange={setTags} />
      </Field>
      <Field label="Notes" htmlFor="add-notes">
        <Textarea id="add-notes" rows={3} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex items-center gap-2">
        <Button className="flex-1" disabled={busy} onClick={() => void submit()}>
          Add transaction
        </Button>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </PanelShell>
  )
}
