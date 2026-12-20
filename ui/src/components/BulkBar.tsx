import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Category } from '@/lib/transactions'

const PLACEHOLDER = '\u0000placeholder'

export function BulkBar({
  count,
  categories,
  busy,
  onReview,
  onCategory,
  onTag,
  onDelete,
  onCancel,
}: {
  count: number
  categories: Category[]
  busy: boolean
  onReview: () => void
  onCategory: (name: string) => void
  onTag: (tag: string) => void
  onDelete: () => void
  onCancel: () => void
}) {
  const [tag, setTag] = useState('')
  const items = [{ value: PLACEHOLDER, label: 'Set category' }, ...categories.map((c) => ({ value: c.name, label: c.name }))]
  const addTag = () => {
    const clean = tag.trim().replace(/^#/, '')
    if (!clean) return
    onTag(clean)
    setTag('')
  }
  return (
    <div role="region" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2 rounded-lg border bg-cheddar-tint px-3 py-2">
      <span className="mr-1 text-sm font-medium">{count} selected</span>
      <Button size="sm" variant="outline" disabled={busy} onClick={onReview}>
        Mark reviewed
      </Button>
      <Select
        items={items}
        value={PLACEHOLDER}
        disabled={busy}
        onValueChange={(v) => v && v !== PLACEHOLDER && onCategory(v as string)}
      >
        <SelectTrigger size="sm" aria-label="Set category" className="min-w-32 bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {items.slice(1).map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault()
          addTag()
        }}
      >
        <Input
          aria-label="Tag to add"
          placeholder="Add tag"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          className="h-7 w-28 bg-background"
        />
        <Button type="submit" size="sm" variant="outline" disabled={busy || !tag.trim()}>
          Add
        </Button>
      </form>
      <Button size="sm" variant="destructive" disabled={busy} onClick={onDelete}>
        Delete
      </Button>
      <Button size="sm" variant="ghost" className="ml-auto" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  )
}
