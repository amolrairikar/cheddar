import { useId, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CategoryPill } from '@/components/CategoryPill'
import {
  countLabel,
  isHexColor,
  MAX_NAME_LENGTH,
  NAME_TAKEN,
  nameProblem,
  normalizeHex,
  PALETTE,
} from '@/lib/categories'
import {
  ApiError,
  createCategory,
  deleteCategory,
  updateCategory,
  type Category,
  type CategoryGroup,
  type CategoryPatch,
} from '@/lib/transactions'

/** What the editor did, so the page can update its list. */
export type EditorResult =
  | { kind: 'created'; category: Category }
  | { kind: 'updated'; original: string; category: Category }
  | { kind: 'deleted'; original: string }

/**
 * The side panel for a new category (`existing` null, in `group`) or an existing one, whose group
 * is shown but cannot be changed. The page keys it by category so every open starts fresh.
 */
export function CategoryEditor({
  existing,
  group,
  categories,
  onDone,
  onClose,
}: {
  existing: Category | null
  group: CategoryGroup
  categories: Category[]
  onDone: (result: EditorResult) => void
  onClose: () => void
}) {
  const [name, setName] = useState(existing?.name ?? '')
  const [color, setColor] = useState(existing?.color ?? PALETTE[0])
  const [hexText, setHexText] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverProblem, setServerProblem] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const nameId = useId()
  const hexId = useId()

  const trimmed = name.trim()
  const problem = serverProblem ?? nameProblem(name, categories, existing?.name ?? null)
  // Nothing is said about an empty name until the user has typed and cleared it.
  const shownProblem = trimmed === '' && !existing && name === '' ? null : problem
  const hexBad = hexText !== null && !isHexColor(hexText)
  const canSave = problem === null && !hexBad && !busy
  const renamed = existing !== null && trimmed !== existing.name
  const showRenameNote = renamed && problem === null && existing.transaction_count > 0

  const change = (patch: { name?: string; color?: string; hexText?: string | null }) => {
    setFailure(null)
    setServerProblem(null)
    if (patch.name !== undefined) setName(patch.name)
    if (patch.color !== undefined) setColor(patch.color)
    if (patch.hexText !== undefined) setHexText(patch.hexText)
  }

  const run = async (action: () => Promise<EditorResult>, what: string) => {
    setBusy(true)
    setFailure(null)
    try {
      onDone(await action())
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setServerProblem(NAME_TAKEN)
      } else {
        console.error(error)
        setFailure(`Could not ${what}. Your changes are still here; try again.`)
      }
    } finally {
      setBusy(false)
    }
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!canSave) return
    if (!existing) {
      void run(async () => {
        const category = await createCategory(trimmed, group, color)
        toast(`Added ${category.name} under ${group}.`)
        return { kind: 'created', category }
      }, 'add the category')
      return
    }
    const patch: CategoryPatch = {}
    if (renamed) patch.name = trimmed
    if (color !== existing.color) patch.color = color
    if (Object.keys(patch).length === 0) {
      onClose()
      return
    }
    void run(async () => {
      const category = await updateCategory(existing.name, patch)
      toast(`Saved ${category.name}.`)
      return { kind: 'updated', original: existing.name, category }
    }, 'save the category')
  }

  const remove = () => {
    if (!existing) return
    void run(async () => {
      await deleteCategory(existing.name)
      toast(`Deleted ${existing.name}.`)
      return { kind: 'deleted', original: existing.name }
    }, 'delete the category')
  }

  return (
    <aside
      aria-label="Category editor"
      className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-md"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{existing ? 'Edit category' : 'New category'}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Close editor" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>

      <form onSubmit={save} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={nameId} className="text-sm font-medium">
            Name
          </label>
          <Input
            id={nameId}
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder="e.g. Pets"
            autoFocus
            aria-invalid={shownProblem !== null}
            aria-describedby={`${nameId}-problem`}
            className="h-11 text-[15px]"
            onChange={(e) => change({ name: e.target.value })}
          />
          <p id={`${nameId}-problem`} role={shownProblem ? 'alert' : undefined} className="min-h-4 text-sm text-destructive">
            {shownProblem}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted px-3 py-2.5">
          <span className="text-sm font-medium">Group</span>
          <span className="text-sm">{existing?.group ?? group}</span>
        </div>

        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 text-sm font-medium">Color</legend>
          <div className="grid grid-cols-8 gap-1.5">
            {PALETTE.map((hex) => {
              const chosen = hex === color.toLowerCase()
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Color ${hex}`}
                  aria-pressed={chosen}
                  onClick={() => change({ color: hex, hexText: null })}
                  className="h-[30px] cursor-pointer rounded-lg border-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  style={{
                    backgroundColor: hex,
                    borderColor: chosen ? 'var(--foreground)' : 'transparent',
                    boxShadow: chosen ? 'inset 0 0 0 2px #fff' : undefined,
                  }}
                />
              )
            })}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor={hexId} className="text-sm text-muted-foreground">
              Custom
            </label>
            <input
              type="color"
              aria-label="Pick any color"
              value={isHexColor(color) ? color.toLowerCase() : '#000000'}
              onChange={(e) => change({ color: e.target.value, hexText: null })}
              className="h-10 w-11 cursor-pointer rounded-lg border bg-card p-0.5"
            />
            <Input
              id={hexId}
              value={hexText ?? color}
              maxLength={7}
              placeholder="#rrggbb"
              aria-invalid={hexBad}
              className="h-10 font-mono"
              onChange={(e) => {
                const text = normalizeHex(e.target.value)
                change(isHexColor(text) ? { color: text.toLowerCase(), hexText: text } : { hexText: text })
              }}
            />
          </div>
          <p role={hexBad ? 'alert' : undefined} className="min-h-4 text-sm text-destructive">
            {hexBad ? 'Use a color like #c8553d.' : null}
          </p>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            Preview
            <CategoryPill
              name={trimmed || 'Category name'}
              categories={[{ name: trimmed || 'Category name', color, group, transaction_count: 0 }]}
            />
          </div>
        </fieldset>

        {showRenameNote && (
          <p className="rounded-lg bg-accent px-3 py-2.5 text-sm">
            Renaming will also update {countLabel(existing.transaction_count)} that use {existing.name}.
          </p>
        )}

        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}

        <div className="flex gap-2.5">
          <Button type="submit" size="lg" disabled={!canSave} className="h-11 flex-1 text-[15px] font-semibold">
            {existing ? 'Save changes' : 'Add category'}
          </Button>
          <Button type="button" variant="outline" size="lg" className="h-11 px-4 text-[15px]" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>

      {existing && (
        <div className="flex flex-col gap-2.5 border-t pt-4">
          {confirming ? (
            <>
              <p role="alert" className="text-sm leading-relaxed">
                Delete {existing.name}?{' '}
                {existing.transaction_count > 0
                  ? `Its ${countLabel(existing.transaction_count)} will become Uncategorized.`
                  : 'No transactions use it.'}
              </p>
              <div className="flex gap-2.5">
                <Button type="button" variant="destructive" className="h-10 flex-1" disabled={busy} onClick={remove}>
                  Yes, delete
                </Button>
                <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setConfirming(false)}>
                  Keep it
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
              Delete category
            </Button>
          )}
        </div>
      )}
    </aside>
  )
}
