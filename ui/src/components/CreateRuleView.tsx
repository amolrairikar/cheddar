import { useState, type FormEvent } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { toast } from 'sonner'
import { RuleForm } from '@/components/RuleForm'
import { Button } from '@/components/ui/button'
import { createRule, draftFromTransaction, problemOf, resultMessage, toPayload, type RuleDraft } from '@/lib/rules'
import { ApiError, type Category, type Transaction } from '@/lib/transactions'

/**
 * The transaction panel's "Create rule" view: the rule form prefilled from the transaction's
 * edits. `onCreated` is called once the rule exists, so the page can load the transactions again.
 */
export function CreateRuleView({
  transaction: t,
  categories,
  tagSuggestions,
  onBack,
  onClose,
  onCreated,
}: {
  transaction: Transaction
  categories: Category[]
  tagSuggestions: string[]
  onBack: () => void
  onClose: () => void
  onCreated: () => void
}) {
  const [draft, setDraft] = useState<RuleDraft>(() => draftFromTransaction(t))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const problem = problemOf(draft)
  const canSave = problem === null && !busy

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const payload = toPayload(draft)
    if (!canSave || !payload) return
    const name = draft.name.trim()
    setBusy(true)
    setFailure(null)
    try {
      const { result } = await createRule({ name, ...payload })
      toast.dismiss()
      toast(resultMessage(name, 'Created', result), {
        duration: 8000,
        action: { label: 'View rules', onClick: () => void (window.location.hash = '#settings/rules') },
      })
      onCreated()
      onBack()
    } catch (error) {
      console.error(error)
      setFailure(
        error instanceof ApiError && error.status === 422
          ? 'The rule was not accepted. Check its values and try again.'
          : 'Could not create the rule. Your changes are still here; try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label="Create rule"
      className="flex flex-col gap-5 p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented && !(e.target as HTMLElement).closest('[data-slot=select-content],[data-slot=popover-content]'))
          onBack()
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Back to transaction" onClick={onBack}>
            <ArrowLeft aria-hidden />
          </Button>
          <h2 className="truncate text-lg font-semibold">Create rule</h2>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Close panel" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Repeat your edits on every matching transaction, past and future. The rule overwrites these fields on matching transactions, including ones you edited by hand.
      </p>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5" noValidate>
        <RuleForm
          draft={draft}
          onChange={(next) => {
            setFailure(null)
            setDraft(next)
          }}
          categories={categories}
          accounts={[t.original_account_name]}
          tagSuggestions={tagSuggestions}
        />
        {problem && <p className="text-sm text-muted-foreground">{problem}</p>}
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}
        <div className="flex gap-2.5">
          <Button type="submit" size="lg" disabled={!canSave} className="h-11 flex-1 text-[15px] font-semibold">
            Create rule
          </Button>
          <Button type="button" variant="outline" size="lg" className="h-11 px-4 text-[15px]" onClick={onBack}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  )
}
