import { act, renderHook, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTransactionEditing } from '@/hooks/use-transaction-editing'
import { tx } from '@/test/fixtures'
import * as lib from '@/lib/transactions'

vi.mock('sonner', () => {
  const toast = Object.assign(vi.fn(), { dismiss: vi.fn(), error: vi.fn() })
  return { toast }
})
vi.mock('@/lib/transactions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/transactions')>()),
  updateTransaction: vi.fn(),
  fetchTransactions: vi.fn(),
  deleteTransactions: vi.fn(),
  restoreTransactions: vi.fn(),
}))

const { toast } = await import('sonner')
const update = vi.mocked(lib.updateTransaction)
const fetchAll = vi.mocked(lib.fetchTransactions)
const del = vi.mocked(lib.deleteTransactions)
const restore = vi.mocked(lib.restoreTransactions)

function setup(initial = [tx({ id: 1 }), tx({ id: 2 })], onRemoved = vi.fn()) {
  const view = renderHook(() => {
    const [transactions, setTransactions] = useState(initial)
    const [categories, setCategories] = useState<lib.Category[]>([])
    return { transactions, editing: useTransactionEditing({ transactions, setTransactions, categories, setCategories, onRemoved }) }
  })
  return { ...view, onRemoved }
}

/** The undo button of the last toast. */
const undoOf = () => {
  const options = vi.mocked(toast).mock.calls.at(-1)![1] as { action?: { onClick: () => void } }
  return options.action!.onClick
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('patchOne', () => {
  it('saves the server copy and offers an undo', async () => {
    update.mockResolvedValueOnce(tx({ id: 1, merchant: 'Costco' }))
    const { result } = setup()
    let ok = false
    await act(async () => {
      ok = await result.current.editing.patchOne(1, { merchant: 'Costco' })
    })
    expect(ok).toBe(true)
    expect(result.current.transactions[0].merchant).toBe('Costco')
    expect(toast).toHaveBeenCalledWith('Saved changes', expect.anything())

    update.mockResolvedValueOnce(tx({ id: 1, merchant: 'Whole Foods' }))
    await act(async () => undoOf()())
    await waitFor(() => expect(result.current.transactions[0].merchant).toBe('Whole Foods'))
  })

  it('keeps the list and reports an error when the save fails', async () => {
    update.mockRejectedValueOnce(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = setup()
    let ok = true
    await act(async () => {
      ok = await result.current.editing.patchOne(1, { merchant: 'Costco' })
    })
    expect(ok).toBe(false)
    expect(result.current.transactions[0].merchant).toBe('Whole Foods')
    expect(toast.error).toHaveBeenCalledWith('Could not save the change. Nothing was changed.')
  })

  it('does nothing for an unknown id', async () => {
    const { result } = setup()
    let ok = true
    await act(async () => {
      ok = await result.current.editing.patchOne(99, { merchant: 'x' })
    })
    expect(ok).toBe(false)
    expect(update).not.toHaveBeenCalled()
  })

  it('reloads the list after a change that re-links recurring transactions', async () => {
    update.mockResolvedValueOnce(tx({ id: 1 }))
    fetchAll.mockResolvedValueOnce([tx({ id: 1 }), tx({ id: 2 }), tx({ id: 3 })])
    const { result } = setup()
    await act(async () => {
      await result.current.editing.patchOne(1, { recurring_transaction_id: null })
    })
    await waitFor(() => expect(result.current.transactions).toHaveLength(3))
  })
})

describe('setReviewed', () => {
  it('marks a transaction reviewed without a toast and clears its pending flag', async () => {
    update.mockResolvedValueOnce(tx({ id: 1, reviewed: true }))
    const { result } = setup()
    await act(async () => {
      await result.current.editing.setReviewed(result.current.transactions[0], true)
    })
    expect(update).toHaveBeenCalledWith(1, { reviewed: true })
    expect(result.current.transactions[0].reviewed).toBe(true)
    expect(result.current.editing.pending.size).toBe(0)
    expect(toast).not.toHaveBeenCalled()
  })
})

describe('deleteIds', () => {
  it('removes the transactions, tells the caller, and undo restores them', async () => {
    del.mockResolvedValueOnce({ deleted: [1], not_found: [] })
    restore.mockResolvedValueOnce({ restored: [1], not_found: [] } as never)
    const { result, onRemoved } = setup()
    await act(async () => {
      await result.current.editing.deleteIds([1])
    })
    expect(result.current.transactions.map((t) => t.id)).toEqual([2])
    expect(onRemoved).toHaveBeenCalledWith([1])
    expect(toast).toHaveBeenCalledWith('Deleted 1 transaction', expect.anything())

    await act(async () => undoOf()())
    await waitFor(() => expect(result.current.transactions.map((t) => t.id).sort()).toEqual([1, 2]))
  })

  it('leaves everything alone when the delete fails', async () => {
    del.mockRejectedValueOnce(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result, onRemoved } = setup()
    await act(async () => {
      await result.current.editing.deleteIds([1])
    })
    expect(result.current.transactions).toHaveLength(2)
    expect(onRemoved).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Could not delete. Nothing was changed.')
  })
})
