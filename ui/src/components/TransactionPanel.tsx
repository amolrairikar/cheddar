import { useState, type ReactNode } from 'react'
import { Check, RotateCcw, Trash2, X } from 'lucide-react'
import { CategoryPicker } from '@/components/CategoryPicker'
import { TagEditor } from '@/components/TagEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatCents } from '@/lib/format'
import {
  RESTORE_ORIGINAL,
  accountName,
  amountInputText,
  categoriesFor,
  direction,
  formatSigned,
  isEdited,
  parseAmount,
  storedAmount,
  type Category,
  type CategoryGroup,
  type Direction,
  groupOf,
  type NewTransaction,
  type Transaction,
  type TransactionPatch,
} from '@/lib/transactions'
import { cn } from '@/lib/utils'

const validDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

function Field({ label, htmlFor, error, children }: { label: string; htmlFor?: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-xs text-loss">
          {error}
        </p>
      )}
    </div>
  )
}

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

/** A text input with a local draft that follows the stored value and saves on blur or Enter. */
function useDraft(stored: string) {
  const [text, setText] = useState(stored)
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(stored)
  if (seen !== stored) {
    setSeen(stored)
    setText(stored)
    setError(null)
  }
  return { text, setText, error, setError }
}

function PanelShell({
  title,
  heading,
  onClose,
  children,
}: {
  title: string
  heading: ReactNode
  onClose: () => void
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
        <Button variant="ghost" size="icon-sm" aria-label="Close panel" onClick={onClose}>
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
  categories,
  tagSuggestions,
  onNewCategory,
  onClose,
}: Shared & {
  transaction: Transaction
  pending: boolean
  onPatch: (patch: TransactionPatch) => Promise<boolean>
  onToggleReview: () => void
  onDelete: () => void
}) {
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
      void onPatch({ amount: storedAmount(parsed, dir) }).then((ok) => !ok && amount.setText(amountInputText(t)))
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

  return (
    <PanelShell
      title="Transaction details"
      onClose={onClose}
      heading={
        <>
          <h2 className="truncate text-lg font-semibold">{t.merchant}</h2>
          <div className="flex items-center gap-2 text-sm">
            <span className={cn('font-medium tabular-nums', dir === 'income' ? 'text-gain' : 'text-loss')}>{formatSigned(t)}</span>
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
