import { useState } from 'react'
import { formatCents, formatPercent, formatShares } from '../lib/format'
import type { AccountGroup as Group } from '../lib/positions'

function AccountGroup({ group }: { group: Group }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="group">
      <button
        type="button"
        className="row group__toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="group__name">
          <svg className={`chevron${open ? ' chevron--open' : ''}`} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M5 3l6 5-6 5" fill="none" stroke="#6F624A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="group__title">{group.account}</span>
        </span>
        <span />
        <span />
        <span className="num" style={{ fontWeight: 700 }}>{formatCents(group.total)}</span>
        <span className="muted">{formatPercent(group.share)} of total</span>
      </button>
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

export function PositionsTable({ groups }: { groups: Group[] }) {
  const total = groups.reduce((s, g) => s + g.total, 0)
  return (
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
          <AccountGroup key={g.account} group={g} />
        ))}
        <div className="total-row">
          <span>Total</span>
          <span>{formatCents(total)}</span>
        </div>
      </div>
    </div>
  )
}
