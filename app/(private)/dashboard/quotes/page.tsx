"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Calculator, Check, Circle, Plus, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { euros, formatDate, postJson, requestJson, StateCard, VerdictBadge, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import type { QuoteCheck, QuoteRow } from "@/lib/kulsan/quotes"
import { cn } from "@/lib/utils"

interface QuotesData {
  rule: QuoteCheck["rule"]
  quotes: QuoteRow[]
}

interface Line {
  id: number
  item: string
  quantity: string
  unitPrice: string
  discount: string
  cost: string
}

const UNAVAILABLE = "The quote check is not available right now. Try again in a moment."
const OFFLINE = "The quote check is not available in offline demo mode: there is no database."

let nextLineId = 1
const emptyLine = (): Line => ({ id: nextLineId++, item: "", quantity: "", unitPrice: "", discount: "", cost: "" })
const num = (value: string) => (value.trim() === "" || !Number.isFinite(Number(value)) ? 0 : Number(value))

function computeTotals(lines: Line[]) {
  let gross = 0
  let cost = 0
  for (const l of lines) {
    gross += num(l.quantity) * num(l.unitPrice)
    cost += num(l.quantity) * num(l.cost)
  }
  const discount = lines.reduce((sum, l) => sum + num(l.quantity) * num(l.unitPrice) * (num(l.discount) / 100), 0)
  const total = gross - discount
  return { gross, discount, total, cost, margin: total > 0 ? ((total - cost) / total) * 100 : null }
}

async function fetchData(): Promise<Loaded<QuotesData>> {
  const res = await requestJson<QuotesData>("/api/kulsan/quotes", undefined, UNAVAILABLE)
  return res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.status === 503 ? OFFLINE : res.message }
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-4", strong && "text-base font-semibold")}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="font-mono tabular-nums">{value}</dd>
    </div>
  )
}

function Verdict({ checked, rule }: { checked: QuoteRow | null; rule: QuoteCheck["rule"] }) {
  if (!checked) {
    return (
      <div className="rounded-lg border border-dashed px-4 py-3 text-sm font-medium text-muted-foreground" role="status">
        {rule ? "Not checked yet" : "No active rule"}
      </div>
    )
  }
  const ok = checked.verdict === "admissible"
  const broken = checked.verdict === "needs_exceptional_approval" ? 1 : 0
  const text = ok ? "Ready to send" : checked.verdict === "no_rule" ? "No active rule" : `${broken} rule broken: needs a manager's approval`
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2 rounded-lg px-4 py-3 text-base font-semibold",
        ok ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" : checked.verdict === "no_rule" ? "bg-muted text-muted-foreground" : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
      )}
    >
      {ok ? <Check className="size-5" aria-hidden="true" /> : <X className="size-5" aria-hidden="true" />}
      {text}
    </div>
  )
}

export default function QuotesPage() {
  usePageTitle("Check a quote")
  const [state, setState] = useState<Loaded<QuotesData>>({ status: "loading" })
  const [reference, setReference] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [lines, setLines] = useState<Line[]>(() => [emptyLine()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checkedId, setCheckedId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const next = await fetchData()
    setState(next)
    return next
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchData().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const totals = useMemo(() => computeTotals(lines), [lines])
  const data = state.status === "ready" ? state.data : null
  const checked = data?.quotes.find((q) => q.id === checkedId) ?? null
  const rule = data?.rule ?? null
  const marginText = totals.margin === null ? "–" : `${totals.margin.toFixed(1)} %`

  const updateLine = (id: number, patch: Partial<Line>) => setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  const removeLine = (id: number) => setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev))

  function reset() {
    setCheckedId(null)
    setError(null)
  }

  function fillExample() {
    reset()
    setReference("Q-EXAMPLE")
    setCustomerName("Example customer")
    setLines([
      { id: nextLineId++, item: "Example service", quantity: "10", unitPrice: "100", discount: "0", cost: "72" },
    ])
  }

  async function check(e: React.FormEvent) {
    e.preventDefault()
    if (totals.total <= 0) return setError("Add a line with a quantity and a unit price.")
    setBusy(true)
    setError(null)
    const res = await postJson<{ quote: { id: string } }>(
      "/api/kulsan/quotes",
      { reference, customerName, amountExclTax: Math.round(totals.total * 100) / 100, directCost: Math.round(totals.cost * 100) / 100 },
      "The quote could not be checked. Try again in a moment.",
    )
    if (!res.ok) {
      setBusy(false)
      return setError(res.message)
    }
    setCheckedId(res.data.quote.id)
    await load()
    setBusy(false)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Check a quote</h1>

      {state.status === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading…
        </p>
      )}
      {state.status === "error" && <StateCard icon={Calculator} message={state.message} />}

      {data && (
        <>
          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-lg">Quote</CardTitle>
                <Button type="button" variant="outline" size="sm" onClick={fillExample}>
                  Try an example
                </Button>
              </CardHeader>
              <CardContent>
                <form onSubmit={check} className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
                    <div className="space-y-1.5">
                      <Label htmlFor="quote-ref">Quote no.</Label>
                      <Input id="quote-ref" required maxLength={60} value={reference} onChange={(e) => { reset(); setReference(e.target.value) }} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="quote-customer">Customer</Label>
                      <Input id="quote-customer" required maxLength={120} value={customerName} onChange={(e) => { reset(); setCustomerName(e.target.value) }} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="hidden grid-cols-[2fr_0.7fr_1fr_0.8fr_1fr_auto] gap-2 text-xs font-medium text-muted-foreground sm:grid" aria-hidden="true">
                      <span>Item</span>
                      <span>Qty</span>
                      <span>Unit price (€)</span>
                      <span>Discount %</span>
                      <span>Unit cost (€)</span>
                      <span className="w-9" />
                    </div>
                    {lines.map((l, i) => {
                      const n = i + 1
                      return (
                        <div key={l.id} role="group" aria-label={`Line ${n}`} className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_0.7fr_1fr_0.8fr_1fr_auto]">
                          <Input aria-label={`Line ${n} item`} placeholder="Item" className="col-span-2 sm:col-span-1" value={l.item} onChange={(e) => { reset(); updateLine(l.id, { item: e.target.value }) }} />
                          <Input aria-label={`Line ${n} quantity`} placeholder="Qty" type="number" inputMode="decimal" min={0} step="any" value={l.quantity} onChange={(e) => { reset(); updateLine(l.id, { quantity: e.target.value }) }} />
                          <Input aria-label={`Line ${n} unit price`} placeholder="Unit price" type="number" inputMode="decimal" min={0} step="0.01" value={l.unitPrice} onChange={(e) => { reset(); updateLine(l.id, { unitPrice: e.target.value }) }} />
                          <Input aria-label={`Line ${n} discount %`} placeholder="Discount %" type="number" inputMode="decimal" min={0} max={100} step="any" value={l.discount} onChange={(e) => { reset(); updateLine(l.id, { discount: e.target.value }) }} />
                          <Input aria-label={`Line ${n} unit cost`} placeholder="Unit cost" type="number" inputMode="decimal" min={0} step="0.01" value={l.cost} onChange={(e) => { reset(); updateLine(l.id, { cost: e.target.value }) }} />
                          <Button type="button" variant="ghost" size="icon" aria-label={`Remove line ${n}`} disabled={lines.length === 1} onClick={() => { reset(); removeLine(l.id) }}>
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      )
                    })}
                    <Button type="button" variant="ghost" size="sm" onClick={() => setLines((prev) => [...prev, emptyLine()])}>
                      <Plus className="size-4" aria-hidden="true" />
                      Add a line
                    </Button>
                  </div>

                  <dl className="ml-auto w-full max-w-xs space-y-1.5 border-t pt-4 text-sm">
                    <TotalRow label="Subtotal" value={`${euros.format(totals.gross)} €`} />
                    <TotalRow label="Discount" value={`-${euros.format(totals.discount)} €`} />
                    <TotalRow label="Total excl. VAT" value={`${euros.format(totals.total)} €`} strong />
                    <TotalRow label="Margin" value={marginText} />
                  </dl>

                  <p aria-live="polite" className="min-h-5 text-sm text-destructive">
                    {error}
                  </p>
                  <Button type="submit" disabled={busy} className="w-full sm:w-auto">
                    {busy ? "Checking…" : "Check"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Verdict checked={checked} rule={rule} />
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Company rules</CardTitle>
                </CardHeader>
                <CardContent>
                  {rule ? (
                    <ul className="space-y-3">
                      <li className="flex items-start gap-3">
                        {!checked ? (
                          <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-label="Not checked" />
                        ) : checked.verdict === "admissible" ? (
                          <Check className="mt-0.5 size-5 shrink-0 text-green-600" aria-label="Passed" />
                        ) : (
                          <X className="mt-0.5 size-5 shrink-0 text-red-600" aria-label="Failed" />
                        )}
                        <div className="min-w-0">
                          <p className="font-medium">{rule.label}</p>
                          <p className="text-sm text-muted-foreground">
                            {checked ? `Margin ${checked.margin} % · rule ≥ ${rule.value} %` : `Rule ≥ ${rule.value} %`}
                          </p>
                        </div>
                      </li>
                    </ul>
                  ) : (
                    <div className="flex flex-col items-start gap-3">
                      <p className="text-sm font-medium">No active rule</p>
                      <Button asChild size="sm" variant="outline">
                        <Link href="/dashboard/rules">Open Company rules</Link>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          {data.quotes.length > 0 && (
            <section aria-labelledby="checked-quotes" className="space-y-2">
              <h2 id="checked-quotes" className="text-lg font-semibold">
                Checked quotes
              </h2>
              <ul className="divide-y rounded-lg border">
                {data.quotes.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                    <span className="min-w-0 truncate font-medium">
                      {q.reference} · {q.customerName}
                    </span>
                    <span className="flex items-center gap-4">
                      <span className="hidden text-xs text-muted-foreground sm:inline">
                        <time dateTime={q.createdAt}>{formatDate(q.createdAt)}</time>
                      </span>
                      <span className="font-mono tabular-nums">{euros.format(q.amountExclTax)} €</span>
                      <span className="font-mono tabular-nums text-muted-foreground">{q.margin} %</span>
                      <VerdictBadge verdict={q.verdict} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
