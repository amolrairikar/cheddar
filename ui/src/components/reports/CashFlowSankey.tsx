import { ResponsiveContainer, Sankey } from 'recharts'
import { ChartTable } from '@/components/dashboard/chart'
import { useTip } from '@/components/reports/useTip'
import { formatCents, formatDollars } from '@/lib/format'
import { formatShare, type FlowLink, type FlowNode } from '@/lib/reports'

const NODE_WIDTH = 14
/** Room for a line of text between two thin nodes. */
const NODE_PADDING = 16
const MARGIN = { top: 28, right: 230, bottom: 12, left: 180 }

interface NodeShape {
  x: number
  y: number
  width: number
  height: number
  index: number
}

interface LinkShape {
  sourceX: number
  sourceY: number
  sourceControlX: number
  targetX: number
  targetY: number
  targetControlX: number
  linkWidth: number
  index: number
}

/** Money flowing from income categories to expense categories. Scrolls sideways when narrow. */
export function CashFlowSankey({ nodes, links }: { nodes: FlowNode[]; links: FlowLink[] }) {
  const { bind, tip } = useTip()
  const height = Math.max(660, nodes.length * 34)

  const node = ({ x, y, width, height: h, index }: NodeShape) => {
    const n = nodes[index]
    const label = `${n.name}  ${formatDollars(n.cents / 100)}`
    const text =
      n.role === 'source'
        ? { x: x - 8, y: y + h / 2 + 4, textAnchor: 'end' as const }
        : n.role === 'target'
          ? { x: x + width + 8, y: y + h / 2 + 4, textAnchor: 'start' as const }
          : { x: x + width / 2, y: y - 8, textAnchor: 'middle' as const }
    return (
      <g key={index}>
        <rect x={x} y={y} width={width} height={Math.max(h, 1.5)} rx={2} fill={n.color} />
        <text {...text} fontSize={12} fill="var(--foreground)" stroke="#fff" strokeWidth={3} paintOrder="stroke">
          {label}
        </text>
      </g>
    )
  }

  const link = (p: LinkShape) => {
    const l = links[p.index]
    const amount = `${formatCents(l.value)} (${formatShare(l.share)})`
    return (
      <path
        key={p.index}
        d={`M${p.sourceX},${p.sourceY}C${p.sourceControlX},${p.sourceY} ${p.targetControlX},${p.targetY} ${p.targetX},${p.targetY}`}
        fill="none"
        stroke={l.color}
        strokeWidth={Math.max(p.linkWidth, 1)}
        role="img"
        tabIndex={0}
        aria-label={`${l.name}: ${amount}`}
        className="[stroke-opacity:0.45] outline-none hover:[stroke-opacity:0.75] focus-visible:[stroke-opacity:0.9]"
        {...bind([{ text: l.name, bold: true }, { text: amount }])}
      />
    )
  }

  return (
    <section aria-label="Where the money went" className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <h2 className="text-base font-semibold">Where the money went</h2>
      <div className="overflow-x-auto">
        <div className="min-w-[680px]" style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <Sankey
              data={{ nodes: nodes.map((n) => ({ name: n.name })), links: links.map((l) => ({ ...l })) }}
              nodeWidth={NODE_WIDTH}
              nodePadding={NODE_PADDING}
              margin={MARGIN}
              // Keep the largest-first order the data is in.
              sort={false}
              iterations={0}
              node={node}
              link={link}
            />
          </ResponsiveContainer>
        </div>
      </div>
      <ChartTable
        caption="Flows from income to expenses"
        columns={['Flow', 'Amount', 'Share']}
        rows={links.map((l) => [l.name, formatCents(l.value), formatShare(l.share)])}
      />
      {tip}
    </section>
  )
}
