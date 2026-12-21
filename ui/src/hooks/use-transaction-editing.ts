import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { toast } from 'sonner'
import {
  ApiError,
  allTags,
  changesRecurrence,
  createCategory,
  deleteTransactions,
  fetchCategories,
  fetchTransactions,
  inversePatch,
  restoreTransactions,
  splitTransaction,
  updateTransaction,
  type Category,
  type CategoryGroup,
  type SplitPartInput,
  type Transaction,
  type TransactionPatch,
} from '@/lib/transactions'

/** Show a toast, with an Undo button when the change can be undone. */
export function notify(message: string, undo?: () => Promise<void>, closeButton = false) {
  toast.dismiss()
  toast(message, {
    duration: 8000,
    closeButton,
    action: undo
      ? {
          label: 'Undo',
          onClick: () => {
            undo().catch((error: unknown) => {
              console.error(error)
              toast.error('Could not undo that change.')
            })
          },
        }
      : undefined,
  })
}

/** Every field a split can change on the first part, for building its undo. */
const SPLIT_TOUCHED: TransactionPatch = {
  merchant: null,
  amount: null,
  transaction_date: null,
  category: null,
  transaction_type: null,
  tags: [],
  notes: null,
}

export interface TransactionEditingOptions {
  transactions: Transaction[]
  setTransactions: Dispatch<SetStateAction<Transaction[]>>
  categories: Category[]
  setCategories: Dispatch<SetStateAction<Category[]>>
  /** Called after transactions leave the list (a delete, or undoing an add or split). */
  onRemoved?: (ids: number[]) => void
  /** How many of these transactions the page's current view would hide, for the split notice. */
  countHidden?: (items: Transaction[]) => number
}

/**
 * Saving and changing transactions with the toasts, undo and error handling shared by every
 * page that edits them: the Transactions page and the Dashboard.
 */
export function useTransactionEditing({
  transactions,
  setTransactions,
  categories,
  setCategories,
  onRemoved,
  countHidden,
}: TransactionEditingOptions) {
  const [pending, setPending] = useState<Set<number>>(new Set())
  const byId = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions])
  const tags = useMemo(() => allTags(transactions), [transactions])

  // Latest values for callbacks that outlive a render (undo, async saves).
  const latest = useRef({ byId, categories })
  useEffect(() => {
    latest.current = { byId, categories }
  })

  const replace = (item: Transaction) =>
    setTransactions((cur) => cur.map((t) => (t.id === item.id ? item : t)))

  /** Swap in the server's latest list, for changes that re-link other transactions. */
  const reloadTransactions = async () => {
    try {
      setTransactions(await fetchTransactions())
    } catch (error) {
      console.error(error)
    }
  }

  /** Save a change from the server's response; false (and an error notice) when it fails. */
  const patchOne = async (
    id: number,
    patch: TransactionPatch,
    message: string | null = 'Saved changes',
  ): Promise<boolean> => {
    const before = latest.current.byId.get(id)
    if (!before) return false
    try {
      replace(await updateTransaction(id, patch))
    } catch (error) {
      console.error(error)
      toast.error('Could not save the change. Nothing was changed.')
      return false
    }
    if (changesRecurrence(patch, before)) void reloadTransactions()
    if (message !== null) {
      notify(message, async () => replace(await updateTransaction(id, inversePatch(before, patch))))
    }
    return true
  }

  /** Unlink one other transaction from the open one's recurring transaction. */
  const unlinkOther = async (id: number): Promise<Transaction | null> => {
    try {
      const item = await updateTransaction(id, { recurring_transaction_id: null })
      replace(item)
      return item
    } catch (error) {
      console.error(error)
      toast.error('Could not unlink the transaction.')
      return null
    }
  }

  const markPending = (id: number, on: boolean) =>
    setPending((cur) => {
      const next = new Set(cur)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const setReviewed = async (t: Transaction, reviewed: boolean) => {
    markPending(t.id, true)
    const ok = await patchOne(t.id, { reviewed }, null)
    markPending(t.id, false)
    return ok
  }

  const ensureCategory = async (name: string, group: CategoryGroup): Promise<string | null> => {
    const find = (list: Category[]) => list.find((c) => c.name.toLowerCase() === name.toLowerCase())
    const existing = find(latest.current.categories)
    if (existing) return existing.name
    try {
      const created = await createCategory(name, group)
      setCategories((cur) => [...cur, created])
      return created.name
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        try {
          const list = await fetchCategories()
          setCategories(list)
          const found = find(list)
          if (found) return found.name
        } catch (reloadError) {
          console.error(reloadError)
        }
      }
      console.error(error)
      toast.error('Could not create the category.')
      return null
    }
  }

  const removeFromView = (ids: number[]) => {
    const gone = new Set(ids)
    setTransactions((cur) => cur.filter((t) => !gone.has(t.id)))
    onRemoved?.(ids)
  }

  const deleteIds = async (ids: number[]) => {
    const snapshot = ids.flatMap((id) => latest.current.byId.get(id) ?? [])
    try {
      const result = await deleteTransactions(ids)
      removeFromView(result.deleted)
      const gone = new Set(result.deleted)
      const failed = ids.length - result.deleted.length
      const noun = result.deleted.length === 1 ? 'transaction' : 'transactions'
      notify(`Deleted ${result.deleted.length} ${noun}${failed ? `; ${failed} could not be deleted` : ''}`, async () => {
        await restoreTransactions(result.deleted)
        setTransactions((cur) => [...cur, ...snapshot.filter((s) => gone.has(s.id) && !cur.some((c) => c.id === s.id))])
      })
    } catch (error) {
      console.error(error)
      toast.error('Could not delete. Nothing was changed.')
    }
  }

  /** Split a transaction: the first part replaces it in the list and the others are added. */
  const splitOne = async (before: Transaction, parts: SplitPartInput[]): Promise<boolean> => {
    let items: Transaction[]
    try {
      items = await splitTransaction(before.id, parts)
    } catch (error) {
      console.error(error)
      toast.error('Could not split the transaction. Nothing was changed.')
      return false
    }
    const [first, ...added] = items
    setTransactions((cur) => [...added, ...cur.map((t) => (t.id === first.id ? first : t))])
    const hidden = (countHidden?.(items) ?? 0) > 0
    notify(`Split into ${items.length} transactions${hidden ? '. Some are hidden by the current filters' : ''}`, async () => {
      const ids = added.map((t) => t.id)
      await deleteTransactions(ids)
      removeFromView(ids)
      replace(await updateTransaction(before.id, inversePatch(before, SPLIT_TOUCHED)))
    })
    return true
  }

  return {
    byId,
    tags,
    latest,
    pending,
    replace,
    reloadTransactions,
    patchOne,
    unlinkOther,
    setReviewed,
    ensureCategory,
    removeFromView,
    deleteIds,
    splitOne,
  }
}
