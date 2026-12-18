import { useEffect, useRef, useState } from 'react'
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
    <div className="editor">
      <span className="group__title">{group.account}</span>
      <input
        ref={input}
        className="editor__input"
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
      <button type="button" className="editor__save" disabled={saving} onClick={() => void save()}>
        Save
      </button>
      <button type="button" className="editor__cancel" onClick={() => onDone(false)}>
        Cancel
      </button>
      {failed && (
        <span className="editor__error" role="alert">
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
    <div className="group">
      <div className="row group__head">
        <div className="group__name">
          <button
            type="button"
            className="icon-button"
            aria-expanded={open}
            aria-label={`${group.account} holdings`}
            onClick={() => setOpen(!open)}
          >
            <svg className={`chevron${open ? ' chevron--open' : ''}`} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M5 3l6 5-6 5" fill="none" stroke="#6F624A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {editing ? (
            <NameEditor group={group} onRename={onRename} onDone={onEditDone} />
          ) : (
            <>
              <span className="group__title">{group.account}</span>
              {group.friendlyName && <span className="group__friendly">({group.friendlyName})</span>}
              <button
                type="button"
                className="icon-button"
                aria-label={
                  group.friendlyName
                    ? `Rename ${group.account} (${group.friendlyName})`
                    : `Add a friendly name to ${group.account}`
                }
                onClick={onEdit}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4zM13.5 6.5l4 4" fill="none" stroke="#6F624A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </>
          )}
        </div>
        <span className="num" style={{ fontWeight: 700 }}>{formatCents(group.total)}</span>
        <span className="muted">{formatPercent(group.share)} of total</span>
      </div>
      {open &&
        group.holdings.map((h) => (
          <div className="row row--holding" key={h.ticker}>
            <span className="ticker">{h.ticker}</span>
            <span className="num">{formatShares(h.quantity)}</span>
            <span className="num">{formatCents(h.price)}</span>
            <span className="num value">{formatCents(h.value)}</span>
            <span className="alloc">
              <span className="alloc__track">
                <span className="alloc__bar" style={{ display: 'block', width: `${(h.allocation * 100).toFixed(1)}%` }} />
              </span>
              <span className="alloc__pct">{formatPercent(h.allocation)}</span>
            </span>
          </div>
        ))}
    </div>
  )
}

export function PositionsTable({ groups, onRename }: { groups: Group[] } & Rename) {
  const total = groups.reduce((s, g) => s + g.total, 0)
  // Only one account is edited at a time; opening another closes the first without saving.
  const [editing, setEditing] = useState<string | null>(null)
  const [status, setStatus] = useState('')

  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 3000)
    return () => clearTimeout(timer)
  }, [status])

  async function rename(account: string, name: string | null) {
    await onRename(account, name)
    setStatus(name ? `${account} renamed to “${name}”` : 'Name removed')
  }

  return (
    <>
      <div className="card table-scroll">
        <div className="table">
          <div className="row row--head">
            <span>Holding</span>
            <span className="num">Shares</span>
            <span className="num">Price</span>
            <span className="num">Value</span>
            <span>Allocation</span>
          </div>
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
          <div className="total-row">
            <span>Total</span>
            <span>{formatCents(total)}</span>
          </div>
        </div>
      </div>
      <div className={`toast${status ? ' toast--shown' : ''}`} role="status">{status}</div>
    </>
  )
}
