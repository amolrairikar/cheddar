import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PAGE_SIZES, pageWindow, type Paging } from '@/lib/transactions'

export function TransactionsPagination({
  paging,
  pageSize,
  onPage,
  onPageSize,
}: {
  paging: Paging
  pageSize: number
  onPage: (page: number) => void
  onPageSize: (size: number) => void
}) {
  const items = PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground" aria-live="polite">
        {paging.label}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={paging.page <= 1} onClick={() => onPage(paging.page - 1)}>
          <ChevronLeft aria-hidden />
          Previous
        </Button>
        {pageWindow(paging.page, paging.pageCount).map((p, i) =>
          p === '…' ? (
            <span key={`gap-${i}`} aria-hidden className="px-1.5 text-muted-foreground">
              …
            </span>
          ) : (
            <Button
              key={p}
              variant={p === paging.page ? 'default' : 'ghost'}
              size="sm"
              aria-label={`Page ${p}`}
              aria-current={p === paging.page ? 'page' : undefined}
              onClick={() => onPage(p)}
              className="min-w-7 tabular-nums"
            >
              {p}
            </Button>
          ),
        )}
        <Button variant="outline" size="sm" disabled={paging.page >= paging.pageCount} onClick={() => onPage(paging.page + 1)}>
          Next
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <div className="flex items-center gap-2 text-muted-foreground">
        <span aria-hidden>Rows per page</span>
        <Select items={items} value={String(pageSize)} onValueChange={(v) => onPageSize(Number(v))}>
          <SelectTrigger size="sm" aria-label="Rows per page" className="w-16">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="min-w-16">
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </nav>
  )
}
