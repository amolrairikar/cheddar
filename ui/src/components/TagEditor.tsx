import { useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'

const clean = (raw: string) => raw.trim().replace(/^#+/, '').trim()

/**
 * Tags as removable chips and a field: Enter or a comma adds one, Backspace in the empty field
 * removes the last. Suggestions are tags used elsewhere.
 */
export function TagEditor({
  tags,
  suggestions,
  disabled,
  onChange,
}: {
  tags: string[]
  suggestions: string[]
  disabled?: boolean
  onChange: (tags: string[]) => void
}) {
  const [text, setText] = useState('')

  const addAll = (raws: string[]) => {
    let next = tags
    for (const raw of raws) {
      const tag = clean(raw)
      if (tag && !next.some((t) => t.toLowerCase() === tag.toLowerCase())) next = [...next, tag]
    }
    if (next !== tags) onChange(next)
  }
  const add = (raw: string) => {
    setText('')
    addAll([raw])
  }

  const query = clean(text).toLowerCase()
  const offered = suggestions
    .filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase()) && s.toLowerCase().includes(query))
    .slice(0, 6)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-2.5 text-xs">
            #{tag}
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              disabled={disabled}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              className="inline-flex size-5 items-center justify-center rounded-full outline-none hover:bg-black/10 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X aria-hidden className="size-3" />
            </button>
          </span>
        ))}
        <Input
          aria-label="Add a tag"
          placeholder="Add tag"
          value={text}
          disabled={disabled}
          onChange={(e) => {
            const value = e.target.value
            if (value.includes(',')) {
              const parts = value.split(',')
              addAll(parts.slice(0, -1))
              setText(parts[parts.length - 1])
            } else {
              setText(value)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add(text)
            } else if (e.key === 'Backspace' && text === '' && tags.length > 0) {
              onChange(tags.slice(0, -1))
            }
          }}
          className="h-7 w-28"
        />
      </div>
      {offered.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs" aria-label="Tag suggestions" role="group">
          <span className="text-muted-foreground">Suggestions</span>
          {offered.map((s) => (
            <button
              key={s}
              type="button"
              disabled={disabled}
              onClick={() => add(s)}
              className="rounded-full border border-dashed px-2 py-0.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              #{s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
