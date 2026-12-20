import type { Ref } from 'react'
import { Search, X } from 'lucide-react'
import { DateRangePicker } from '@/components/DateRangePicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  UNCATEGORIZED,
  defaultRange,
  rangeLabel,
  sameRange,
  type Category,
  type Direction,
  type Filters,
} from '@/lib/transactions'

const ANY = '\u0000any'

function FilterSelect({
  label,
  value,
  anyLabel,
  options,
  onChange,
}: {
  label: string
  value: string | null
  anyLabel: string
  options: { value: string; label: string }[]
  onChange: (value: string | null) => void
}) {
  const items = [{ value: ANY, label: anyLabel }, ...options]
  return (
    <Select
      value={value ?? ANY}
      items={items}
      onValueChange={(v) => onChange(v === ANY || v === null ? null : (v as string))}
    >
      <SelectTrigger size="default" aria-label={label} className="h-9 min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="min-w-48">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function TransactionsToolbar({
  filters,
  today,
  categories,
  accounts,
  tags,
  searchRef,
  onChange,
}: {
  filters: Filters
  today: string
  categories: Category[]
  accounts: string[]
  tags: string[]
  searchRef: Ref<HTMLInputElement>
  onChange: (next: Filters) => void
}) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  const dflt = defaultRange(today)
  const customRange = !sameRange(filters.range, dflt)

  const chips: { key: string; label: string; clear: () => void }[] = []
  if (filters.search.trim()) chips.push({ key: 'search', label: `Search: ${filters.search.trim()}`, clear: () => set({ search: '' }) })
  if (customRange) chips.push({ key: 'range', label: `Date: ${rangeLabel(filters.range)}`, clear: () => set({ range: dflt }) })
  if (filters.category !== null) {
    chips.push({
      key: 'category',
      label: `Category: ${filters.category === UNCATEGORIZED ? 'Uncategorized' : filters.category}`,
      clear: () => set({ category: null }),
    })
  }
  if (filters.account !== null) chips.push({ key: 'account', label: `Account: ${filters.account}`, clear: () => set({ account: null }) })
  if (filters.tag !== null) chips.push({ key: 'tag', label: `Tag: #${filters.tag}`, clear: () => set({ tag: null }) })
  if (filters.type !== null) {
    chips.push({ key: 'type', label: `Type: ${filters.type === 'expense' ? 'Expense' : 'Income'}`, clear: () => set({ type: null }) })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={searchRef}
          type="search"
          aria-label="Search transactions"
          placeholder="Search merchant, notes, category, account, tag or amount"
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.blur()
          }}
          className="h-9 w-full border-border bg-card pl-9 dark:border-input dark:bg-card"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <DateRangePicker range={filters.range} today={today} onChange={(range) => set({ range })} />
        <FilterSelect
          label="Category"
          value={filters.category}
          anyLabel="All categories"
          options={[
            ...categories.map((c) => ({ value: c.name, label: c.name })),
            { value: UNCATEGORIZED, label: 'Uncategorized' },
          ]}
          onChange={(category) => set({ category })}
        />
        <FilterSelect
          label="Account"
          value={filters.account}
          anyLabel="All accounts"
          options={accounts.map((a) => ({ value: a, label: a }))}
          onChange={(account) => set({ account })}
        />
        <FilterSelect
          label="Tag"
          value={filters.tag}
          anyLabel="All tags"
          options={tags.map((t) => ({ value: t, label: `#${t}` }))}
          onChange={(tag) => set({ tag })}
        />
        <FilterSelect
          label="Type"
          value={filters.type}
          anyLabel="Income & expenses"
          options={[
            { value: 'expense', label: 'Expenses' },
            { value: 'income', label: 'Income' },
          ]}
          onChange={(type) => set({ type: type as Direction | null })}
        />
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Active filters" role="group">
          {chips.map((chip) => (
            <span key={chip.key} className="inline-flex items-center gap-1 rounded-full bg-cheddar-tint py-0.5 pr-1 pl-2.5 text-xs">
              {chip.label}
              <button
                type="button"
                aria-label={`Remove filter ${chip.label}`}
                onClick={chip.clear}
                className="inline-flex size-5 items-center justify-center rounded-full outline-none hover:bg-black/10 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <X aria-hidden className="size-3" />
              </button>
            </span>
          ))}
          <Button variant="ghost" size="xs" onClick={() => onChange({ ...filters, search: '', category: null, account: null, tag: null, type: null, range: dflt })}>
            Clear all
          </Button>
        </div>
      )}
    </div>
  )
}

