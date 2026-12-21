import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CategoryEditor, type EditorResult } from '@/components/CategoryEditor'
import { countLabel, inGroup } from '@/lib/categories'
import { fetchCategories, type Category, type CategoryGroup } from '@/lib/transactions'
import { cn } from '@/lib/utils'

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; categories: Category[] }

/** Which category the side panel is for: an existing one, or a new one in a group. */
type Editing = { kind: 'edit'; name: string } | { kind: 'new'; group: CategoryGroup }

const GROUPS: CategoryGroup[] = ['Income', 'Expenses']

export function CategoriesPage() {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [editing, setEditing] = useState<Editing | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchCategories(controller.signal)
      .then((categories) => setLoad({ status: 'ready', categories }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setLoad({ status: 'error' })
        }
      })
    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => {
    setLoad({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const apply = (result: EditorResult) => {
    setLoad((cur) => {
      if (cur.status !== 'ready') return cur
      const rest = cur.categories.filter(
        (c) => c.name !== (result.kind === 'created' ? result.category.name : result.original),
      )
      return {
        status: 'ready',
        categories: result.kind === 'deleted' ? rest : [...rest, result.category],
      }
    })
    setEditing(null)
  }

  const header = (
    <div>
      <p className="mb-1.5 text-sm text-muted-foreground">Settings</p>
      <h1 className="text-3xl font-semibold tracking-tight">Categories</h1>
    </div>
  )

  if (load.status === 'loading') {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading categories">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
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
          <p>Categories could not be loaded.</p>
          <Button variant="outline" onClick={retry}>
            Retry
          </Button>
        </div>
      </div>
    )
  }

  const { categories } = load
  const selected = editing?.kind === 'edit' ? categories.find((c) => c.name === editing.name) : undefined

  return (
    <div className="flex flex-col gap-6">
      {header}
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6">
          {GROUPS.map((group) => {
            const list = inGroup(categories, group)
            return (
              <section key={group} aria-label={group} className="overflow-hidden rounded-2xl border bg-card">
                <header className="flex items-center justify-between border-b bg-muted px-5 py-3.5">
                  <h2 className="text-base font-semibold">{group}</h2>
                  <span className="text-sm text-muted-foreground">
                    {list.length} {list.length === 1 ? 'category' : 'categories'}
                  </span>
                </header>
                <ul>
                  {list.map((c) => {
                    const isSelected = selected?.name === c.name
                    return (
                      <li key={c.name} className="border-b">
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setEditing({ kind: 'edit', name: c.name })}
                          className={cn(
                            'flex min-h-12 w-full cursor-pointer items-center gap-3.5 px-5 py-3 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                            isSelected && 'bg-accent hover:bg-accent',
                          )}
                        >
                          <span
                            aria-hidden
                            className="size-3.5 shrink-0 rounded-full"
                            style={{ backgroundColor: c.color ?? '#8a7d63' }}
                          />
                          <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                          <span className="whitespace-nowrap text-muted-foreground">
                            {countLabel(c.transaction_count)}
                          </span>
                          <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <button
                  type="button"
                  aria-label={`Add category to ${group}`}
                  onClick={() => setEditing({ kind: 'new', group })}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-2.5 px-5 py-3 text-left text-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Plus aria-hidden className="size-4" />
                  Add category
                </button>
              </section>
            )
          })}
        </div>

        {editing && (editing.kind === 'new' || selected) && (
          <div className="min-w-[280px] flex-[0_1_340px]">
            <CategoryEditor
              key={editing.kind === 'edit' ? `edit:${editing.name}` : `new:${editing.group}`}
              existing={editing.kind === 'edit' ? (selected ?? null) : null}
              group={editing.kind === 'new' ? editing.group : (selected?.group ?? 'Expenses')}
              categories={categories}
              onDone={apply}
              onClose={() => setEditing(null)}
            />
          </div>
        )}
      </div>
    </div>
  )
}
