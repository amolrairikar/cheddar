import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { Category } from '@/lib/transactions'

const NEUTRAL = '#8a7d63'

/**
 * Every category as a colored pill. Choosing the selected one again clears it, and "+ New"
 * takes a name: `onNew` finds or creates the category and resolves to its name.
 */
export function CategoryPicker({
  categories,
  value,
  disabled,
  onChange,
  onNew,
}: {
  categories: Category[]
  value: string | null
  disabled?: boolean
  onChange: (name: string | null) => void
  onNew: (name: string) => Promise<string | null>
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setBusy(true)
    const chosen = await onNew(trimmed)
    setBusy(false)
    if (chosen !== null) {
      onChange(chosen)
      setName('')
      setAdding(false)
    }
  }

  return (
    <div role="group" aria-label="Category" className="flex flex-wrap items-center gap-1.5">
      {categories.map((c) => {
        const selected = c.name === value
        const color = c.color ?? NEUTRAL
        return (
          <button
            key={c.name}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChange(selected ? null : c.name)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
              selected ? 'border-foreground' : 'border-transparent',
            )}
            style={{ backgroundColor: `color-mix(in srgb, ${color} ${selected ? 30 : 15}%, white)` }}
          >
            <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: color }} />
            {c.name}
          </button>
        )
      })}
      {adding ? (
        <Input
          autoFocus
          aria-label="New category name"
          placeholder="New category"
          value={name}
          disabled={busy}
          maxLength={50}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void submit()
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              setAdding(false)
              setName('')
            }
          }}
          onBlur={() => {
            if (!name.trim() && !busy) setAdding(false)
          }}
          className="h-7 w-36"
        />
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
        >
          <Plus aria-hidden className="size-3" />
          New
        </button>
      )}
    </div>
  )
}
