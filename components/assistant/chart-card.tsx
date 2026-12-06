"use client"

import { useId, useState } from "react"
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Table2 } from "lucide-react"
import type { ChartSpec } from "@/lib/kulsan/types"

const COLORS = [1, 2, 3, 4, 5].map((n) => `hsl(var(--chart-${n}))`)
const BRAND = COLORS[0]
const AXIS = { fontSize: 11, fill: "hsl(var(--muted-foreground))" }

const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 })

export function ChartCard({ chart }: { chart: ChartSpec }) {
  const [showData, setShowData] = useState(false)
  const tableId = useId()
  const format = (value: number) => (chart.unit ? `${number.format(value)} ${chart.unit}` : number.format(value))
  const tooltip = (
    <Tooltip
      formatter={(value) => format(Number(value))}
      contentStyle={{ borderRadius: 8, border: "1px solid hsl(var(--border))", background: "hsl(var(--background))", fontSize: 12 }}
    />
  )
  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
      <XAxis dataKey="label" tick={AXIS} tickLine={false} interval="preserveStartEnd" label={chart.xLabel ? { value: chart.xLabel, position: "insideBottom", offset: -4, ...AXIS } : undefined} height={chart.xLabel ? 40 : 30} />
      <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => compact.format(Number(v))} label={chart.yLabel ? { value: chart.yLabel, angle: -90, position: "insideLeft", ...AXIS } : undefined} />
    </>
  )

  return (
    <figure className="mt-4 rounded-xl border border-border bg-background p-4">
      <figcaption className="text-sm font-semibold leading-snug">
        {chart.title}
        {chart.unit && <span className="ml-1.5 font-normal text-muted-foreground">({chart.unit})</span>}
      </figcaption>
      <div role="img" aria-label={chart.title} className="mt-3 h-[260px] w-full text-xs">
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === "pie" ? (
            <PieChart>
              <Pie data={chart.data} dataKey="value" nameKey="label" outerRadius="80%" stroke="hsl(var(--background))">
                {chart.data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              {tooltip}
            </PieChart>
          ) : chart.type === "line" ? (
            <LineChart data={chart.data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              {axes}
              {tooltip}
              <Line type="monotone" dataKey="value" stroke={BRAND} strokeWidth={2} dot={{ r: 3, fill: BRAND }} />
            </LineChart>
          ) : (
            <BarChart data={chart.data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              {axes}
              {tooltip}
              <Bar dataKey="value" fill={BRAND} radius={[4, 4, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <button
        type="button"
        onClick={() => setShowData((v) => !v)}
        aria-expanded={showData}
        aria-controls={tableId}
        className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Table2 className="h-3.5 w-3.5" aria-hidden />
        {showData ? "Hide data" : "Show data"}
      </button>
      {showData && (
        <table id={tableId} className="mt-2 w-full text-left text-xs">
          <caption className="sr-only">{chart.title}</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="py-1 pr-3 font-medium">{chart.xLabel ?? "Label"}</th>
              <th scope="col" className="py-1 text-right font-medium">{chart.yLabel ?? "Value"}</th>
            </tr>
          </thead>
          <tbody>
            {chart.data.map((d, i) => (
              <tr key={i} className="border-b border-border/50 last:border-0">
                <td className="py-1 pr-3">{d.label}</td>
                <td className="py-1 text-right font-mono">{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  )
}
