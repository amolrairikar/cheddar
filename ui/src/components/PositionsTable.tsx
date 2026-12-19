import { ChevronRight, Pencil } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatCents, formatPercent, formatShares } from '../lib/format'
import type { AccountGroup as Group } from '../lib/positions'

const MAX_NAME = 50

interface Rename {
  /** Saves the name (null clears it); rejects when the API refuses. */
  onRename: (account: string, name: string | null) => Promise<void>
}

function NameEditor({
  group,
  onRename,
  onDone,
}: { group: Group; onDone: (saved: boolean) => void } & Rename) {
  const [draft, setDraft] = useState(group.friendlyName ?? '')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  async function save() {
    if (saving) return
    setSaving(true)
    setFailed(false)
    try {
      await onRename(group.account, draft.trim() || null)
      onDone(true)
    } catch (error) {
      console.error(error)
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="font-bold">{group.account}</span>
      <Input
        ref={input}
        className="h-11 w-55 max-w-full rounded-xl border-2 border-cheddar-deep bg-card px-3.5 text-base"
        type="text"
        value={draft}
        maxLength={MAX_NAME}
        placeholder="e.g. Roth IRA"
        aria-label={`Friendly name for ${group.account}`}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            void save()
          } else if (e.key === 'Escape') {
            onDone(false)
          }
        }}
      />
      <Button
        type="button"
        className="h-11 rounded-full px-5 font-semibold"
        disabled={saving}
        onClick={() => void save()}
      >
        Save
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="h-11 rounded-full px-4 font-semibold text-muted-foreground"
        onClick={() => onDone(false)}
      >
        Cancel
      </Button>
      {failed && (
        <span className="text-sm font-semibold text-destructive" role="alert">
          Couldn’t save the name. Try again.
        </span>
      )}
    </div>
  )
}

function AccountGroup({
  group,
  editing,
  onEdit,
  onEditDone,
  onRename,
}: {
  group: Group
  editing: boolean
  onEdit: () => void
  onEditDone: (saved: boolean) => void
} & Rename) {
  const [open, setOpen] = useState(true)
  return (
    <TableBody>
      <TableRow className="bg-cheddar-wash hover:bg-cheddar-wash">
        <TableCell colSpan={3} className="px-6 py-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Button
              type="button"
              variant="ghost"
              className="size-11 rounded-xl hover:bg-cheddar-tint"
              aria-expanded={open}
              aria-label={`${group.account} holdings`}
              onClick={() => setOpen(!open)}
            >
              <ChevronRight className={cn('size-4 transition-transform', open && 'rotate-90')} aria-hidden="true" />
            </Button>
            {editing ? (
              <NameEditor group={group} onRename={onRename} onDone={onEditDone} />
            ) : (
              <>
                <span className="font-bold">{group.account}</span>
                {group.friendlyName && (
                  <span className="font-medium text-muted-foreground">({group.friendlyName})</span>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  className="size-11 rounded-xl hover:bg-cheddar-tint"
                  aria-label={
                    group.friendlyName
                      ? `Rename ${group.account} (${group.friendlyName})`
                      : `Add a friendly name to ${group.account}`
                  }
                  onClick={onEdit}
                >
                  <Pencil className="size-4.5 text-muted-foreground" aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        </TableCell>
        <TableCell className="px-6 py-1 text-right font-bold">{formatCents(group.total)}</TableCell>
        <TableCell className="px-6 py-1 text-[13px] text-muted-foreground">
          {formatPercent(group.share)} of total
        </TableCell>
      </TableRow>
      {open &&
        group.holdings.map((h) => (
          <TableRow key={h.ticker} className="border-border/60">
            <TableCell className="py-3.5 pr-6 pl-13 font-bold">{h.ticker}</TableCell>
            <TableCell className="px-6 py-3.5 text-right">{formatShares(h.quantity)}</TableCell>
            <TableCell className="px-6 py-3.5 text-right">{formatCents(h.price)}</TableCell>
            <TableCell className="px-6 py-3.5 text-right font-semibold">{formatCents(h.value)}</TableCell>
            <TableCell className="px-6 py-3.5">
              <div className="flex items-center gap-2.5">
                <Progress
                  value={h.allocation * 100}
                  aria-label={`${h.ticker} allocation`}
                  className="flex-1 gap-0 [&_[data-slot=progress-indicator]]:rounded-full [&_[data-slot=progress-indicator]]:bg-cheddar-deep [&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:rounded-full [&_[data-slot=progress-track]]:bg-accent"
                />
                <span className="w-10 text-right text-[13px] text-muted-foreground">
                  {formatPercent(h.allocation)}
                </span>
              </div>
            </TableCell>
          </TableRow>
        ))}
    </TableBody>
  )
}

export function PositionsTable({ groups, onRename }: { groups: Group[] } & Rename) {
  const total = groups.reduce((s, g) => s + g.total, 0)
  // Only one account is edited at a time; opening another closes the first without saving.
  const [editing, setEditing] = useState<string | null>(null)

  async function rename(account: string, name: string | null) {
    await onRename(account, name)
    toast(name ? `${account} renamed to “${name}”` : 'Name removed')
  }

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <Table className="min-w-155">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-auto px-6 py-3.5 text-[13px] font-semibold text-muted-foreground">Holding</TableHead>
            <TableHead className="h-auto px-6 py-3.5 text-right text-[13px] font-semibold text-muted-foreground">Shares</TableHead>
            <TableHead className="h-auto px-6 py-3.5 text-right text-[13px] font-semibold text-muted-foreground">Price</TableHead>
            <TableHead className="h-auto px-6 py-3.5 text-right text-[13px] font-semibold text-muted-foreground">Value</TableHead>
            <TableHead className="h-auto px-6 py-3.5 text-[13px] font-semibold text-muted-foreground">Allocation</TableHead>
          </TableRow>
        </TableHeader>
        {groups.map((g) => (
          <AccountGroup
            key={g.account}
            group={g}
            editing={editing === g.account}
            onEdit={() => setEditing(g.account)}
            onEditDone={() => setEditing(null)}
            onRename={rename}
          />
        ))}
        <tfoot>
          <TableRow className="border-0 font-bold hover:bg-transparent">
            <TableCell className="px-6 py-4" colSpan={3}>Total</TableCell>
            <TableCell className="px-6 py-4 text-right">{formatCents(total)}</TableCell>
            <TableCell />
          </TableRow>
        </tfoot>
      </Table>
    </Card>
  )
}
