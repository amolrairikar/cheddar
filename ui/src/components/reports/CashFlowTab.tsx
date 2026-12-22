import { useMemo, useState } from 'react'
import { CashFlowChart } from '@/components/reports/CashFlowChart'
import { CashFlowSankey } from '@/components/reports/CashFlowSankey'
import { RangeSelect } from '@/components/reports/RangeSelect'
import { cashFlowMonths, sankeyData } from '@/lib/reports'
import type { Category, Transaction } from '@/lib/transactions'

const SPANS = [
  { value: '3', label: 'Last 3 months' },
  { value: '6', label: 'Last 6 months' },
  { value: '12', label: 'Last 12 months' },
]

export function CashFlowTab({
  transactions,
  categories,
  today,
}: {
  transactions: Transaction[]
  categories: Category[]
  today: string
}) {
  const [span, setSpan] = useState('6')
  const months = useMemo(() => cashFlowMonths(transactions, today, Number(span)), [transactions, today, span])
  const sankey = useMemo(
    () => sankeyData(transactions, categories, today, Number(span)),
    [transactions, categories, today, span],
  )

  return (
    <div className="flex flex-col gap-4">
      <div>
        <RangeSelect label="Months" items={SPANS} value={span} onChange={setSpan} />
      </div>
      {sankey === null ? (
        <p className="rounded-2xl border bg-card px-6 py-16 text-center text-sm">No transactions in these months.</p>
      ) : (
        <>
          <CashFlowChart months={months} />
          <CashFlowSankey nodes={sankey.nodes} links={sankey.links} />
        </>
      )}
    </div>
  )
}
