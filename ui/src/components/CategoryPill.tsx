import { cn } from '@/lib/utils'
import type { Category } from '@/lib/transactions'

const NEUTRAL = '#8a7d63'

/** A category name with a dot in its color on a light tint of it; dark text keeps the contrast. */
export function CategoryPill({
  name,
  categories,
  className,
}: {
  name: string | null
  categories: Category[]
  className?: string
}) {
  if (name === null) {
    return (
      <span className={cn('inline-flex items-center rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground', className)}>
        Uncategorized
      </span>
    )
  }
  const color = categories.find((c) => c.name === name)?.color ?? NEUTRAL
  return (
    <span
      className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium text-foreground', className)}
      style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, white)` }}
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="truncate">{name}</span>
    </span>
  )
}
