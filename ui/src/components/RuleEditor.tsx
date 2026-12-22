import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { RuleForm } from '@/components/RuleForm'
import { Button } from '@/components/ui/button'
import {
  createRule,
  deleteRule,
  draftOf,
  emptyDraft,
  patchFor,
  patchRule,
  problemOf,
  resultMessage,
  toPayload,
  type Rule,
  type RuleDraft,
} from '@/lib/rules'
import { ApiError, type Category } from '@/lib/transactions'

/**
 * The side panel for a new rule (`rule` null) or an existing one. The page keys it by rule so
 * every open starts fresh. `onChanged` is called after the rules changed on the server.
 */
export function RuleEditor({
  rule,
  categories,
  accounts,
  tagSuggestions,
  onChanged,
  onClose,
}: {
  rule: Rule | null
  categories: Category[]
  accounts: string[]
  tagSuggestions: string[]
  onChanged: () => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<RuleDraft>(() => (rule ? draftOf(rule) : emptyDraft()))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const problem = problemOf(draft)
  const canSave = problem === null && !busy

  const change = (next: RuleDraft) => {
    setFailure(null)
    setDraft(next)
  }

  const run = async (action: () => Promise<void>, what: string) => {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      onChanged()
    } catch (error) {
      console.error(error)
      setFailure(
        error instanceof ApiError && error.status === 422
          ? `The rule was not accepted. Check its values and try again.`
          : `Could not ${what}. Your changes are still here; try again.`,
      )
    } finally {
      setBusy(false)
    }
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    const payload = toPayload(draft)
    if (!canSave || !payload) return
    const name = draft.name.trim()
    if (!rule) {
      void run(async () => {
        toast(resultMessage(name, 'Created', (await createRule({ name, ...payload })).result))
      }, 'create the rule')
      return
    }
    const patch = patchFor(rule, draft)
    if (Object.keys(patch).length === 0) {
      onClose()
      return
    }
    void run(async () => {
      toast(resultMessage(name, 'Saved', (await patchRule(rule.id, patch)).result))
    }, 'save the rule')
  }

  const remove = (keepChanges: boolean) => {
    if (!rule) return
    void run(async () => {
      await deleteRule(rule.id, keepChanges)
      toast(`Deleted ${rule.name}.`)
    }, 'delete the rule')
  }

  const splits = rule !== null && 'split' in rule.actions

  return (
    <aside aria-label="Rule editor" className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-md">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{rule ? 'Edit rule' : 'New rule'}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Close editor" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>

      <form onSubmit={save} className="flex flex-col gap-5" noValidate>
        <RuleForm
          draft={draft}
          onChange={change}
          categories={categories}
          accounts={accounts}
          tagSuggestions={tagSuggestions}
          ruleId={rule?.id}
        />

        {problem && <p className="text-sm text-muted-foreground">{problem}</p>}
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}

        <div className="flex gap-2.5">
          <Button type="submit" size="lg" disabled={!canSave} className="h-11 flex-1 text-[15px] font-semibold">
            {rule ? 'Save changes' : 'Create rule'}
          </Button>
          <Button type="button" variant="outline" size="lg" className="h-11 px-4 text-[15px]" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>

      {rule && (
        <div className="flex flex-col gap-2.5 border-t pt-4">
          {confirming ? (
            <>
              <p role="alert" className="text-sm leading-relaxed">
                Delete {rule.name}? What should happen to the changes it made?
                {splits && ' Transactions it split stay split either way.'}
              </p>
              <div className="flex flex-col gap-2">
                <Button type="button" variant="destructive" className="h-10" disabled={busy} onClick={() => remove(false)}>
                  Delete and undo its changes
                </Button>
                <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => remove(true)}>
                  Delete and keep changes
                </Button>
                <Button type="button" variant="ghost" className="h-10" onClick={() => setConfirming(false)}>
                  Keep the rule
                </Button>
              </div>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-10 border-destructive text-destructive hover:text-destructive"
              onClick={() => setConfirming(true)}
            >
              Delete rule
            </Button>
          )}
        </div>
      )}
    </aside>
  )
}
