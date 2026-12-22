import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { RuleEditor } from '@/components/RuleEditor'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { fetchRules, matchLabel, patchRule, reorderRules, summary, type Rule } from '@/lib/rules'
import {
  allTags,
  fetchCategories,
  fetchTransactions,
  type Category,
  type Transaction,
} from '@/lib/transactions'
import { cn } from '@/lib/utils'

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rules: Rule[] }

/** Which rule the side panel is for: an existing one, or a new one. */
type Editing = { kind: 'edit'; id: number } | { kind: 'new' }

const changedText = (n: number) => `${n} ${n === 1 ? 'transaction' : 'transactions'} changed.`

function Switch({
  checked,
  label,
  disabled,
  onChange,
}: {
  checked: boolean
  label: string
  disabled: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-6 w-10 flex-none cursor-pointer rounded-full border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'border-primary bg-primary' : 'bg-muted',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform',
          checked && 'translate-x-4',
        )}
      />
    </button>
  )
}

export function RulesPage() {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [editing, setEditing] = useState<Editing | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])

  useEffect(() => {
    const controller = new AbortController()
    fetchRules(controller.signal)
      .then((rules) => setLoad({ status: 'ready', rules }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setLoad({ status: 'error' })
        }
      })
    return () => controller.abort()
  }, [attempt])

  // Choices for the editor. Without them the form still works: categories just cannot be chosen.
  useEffect(() => {
    const controller = new AbortController()
    fetchCategories(controller.signal).then(setCategories, () => {})
    fetchTransactions(controller.signal).then(setTransactions, () => {})
    return () => controller.abort()
  }, [])

  const accounts = useMemo(
    () => [...new Set(transactions.map((t) => t.original_account_name))].sort(),
    [transactions],
  )
  const tagSuggestions = useMemo(() => allTags(transactions), [transactions])

  const retry = useCallback(() => {
    setLoad({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  /** Load the rules again without showing the placeholders, and close the panel. */
  const changed = useCallback(() => {
    setEditing(null)
    fetchRules().then(
      (rules) => setLoad({ status: 'ready', rules }),
      (error: unknown) => {
        console.error(error)
        setLoad({ status: 'error' })
      },
    )
  }, [])

  const header = (
    <div>
      <p className="mb-1.5 text-sm text-muted-foreground">Settings</p>
      <h1 className="text-3xl font-semibold tracking-tight">Rules</h1>
    </div>
  )

  if (load.status === 'loading') {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading rules">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </div>
    )
  }
  if (load.status === 'error') {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
          <p>Rules could not be loaded.</p>
          <Button variant="outline" onClick={retry}>
            Retry
          </Button>
        </div>
      </div>
    )
  }

  const { rules } = load
  const selected = editing?.kind === 'edit' ? rules.find((r) => r.id === editing.id) : undefined

  const attemptChange = async (action: () => Promise<void>, what: string) => {
    setBusy(true)
    setFailure(null)
    try {
      await action()
    } catch (error) {
      console.error(error)
      setFailure(`Could not ${what}. Nothing was changed.`)
    } finally {
      setBusy(false)
    }
  }

  const move = (index: number, by: -1 | 1) => {
    const ids = rules.map((r) => r.id)
    ;[ids[index], ids[index + by]] = [ids[index + by], ids[index]]
    void attemptChange(async () => {
      setLoad({ status: 'ready', rules: await reorderRules(ids) })
      toast(`Moved ${rules[index].name} to position ${index + by + 1}.`)
    }, 'move the rule')
  }

  const toggle = (rule: Rule, enabled: boolean) =>
    void attemptChange(async () => {
      const { result } = await patchRule(rule.id, { enabled })
      setLoad({ status: 'ready', rules: await fetchRules() })
      toast(`${rule.name} is ${enabled ? 'on' : 'off'}. ${changedText(result.changed)}`)
    }, 'change the rule')

  return (
    <div className="flex flex-col gap-6">
      {header}
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Rules" className="min-w-0 flex-[1_1_440px] overflow-hidden rounded-2xl border bg-card">
          {rules.length === 0 && <p className="border-b px-5 py-4 text-sm text-muted-foreground">No rules yet.</p>}
          <ol>
            {rules.map((rule, index) => {
              const isSelected = selected?.id === rule.id
              return (
                <li
                  key={rule.id}
                  className={cn('flex items-center gap-3 border-b px-3 py-2', !rule.enabled && 'opacity-60', isSelected && 'bg-accent')}
                >
                  <span aria-hidden className="w-6 flex-none text-center text-sm text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setEditing({ kind: 'edit', id: rule.id })}
                    className="flex min-h-12 min-w-0 flex-1 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="max-w-full truncate text-sm font-medium">{rule.name}</span>
                    <span className="max-w-full truncate text-xs text-muted-foreground">{summary(rule)}</span>
                  </button>
                  <span className="hidden flex-none text-sm whitespace-nowrap text-muted-foreground sm:inline">
                    {matchLabel(rule.matched_count)}
                  </span>
                  <Switch
                    checked={rule.enabled}
                    label={`${rule.name} on`}
                    disabled={busy}
                    onChange={(on) => toggle(rule, on)}
                  />
                  <div className="flex flex-none">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move ${rule.name} up`}
                      disabled={busy || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move ${rule.name} down`}
                      disabled={busy || index === rules.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown aria-hidden />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
          <button
            type="button"
            onClick={() => setEditing({ kind: 'new' })}
            className="flex min-h-12 w-full cursor-pointer items-center gap-2.5 px-5 py-3 text-left text-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Plus aria-hidden className="size-4" />
            New rule
          </button>
        </section>

        {editing && (editing.kind === 'new' || selected) && (
          <div className="min-w-[320px] flex-[0_1_460px]">
            <RuleEditor
              key={editing.kind === 'edit' ? `edit:${editing.id}` : 'new'}
              rule={editing.kind === 'edit' ? (selected ?? null) : null}
              categories={categories}
              accounts={accounts}
              tagSuggestions={tagSuggestions}
              onChanged={changed}
              onClose={() => setEditing(null)}
            />
          </div>
        )}
      </div>
    </div>
  )
}
