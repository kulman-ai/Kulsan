"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Calculator, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { euros, formatDate, PageHeader, postJson, requestJson, StateCard, VerdictBadge, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import type { QuoteCheck, QuoteRow } from "@/lib/kulsan/quotes"
import { cn } from "@/lib/utils"

interface QuotesData {
  rule: QuoteCheck["rule"]
  quotes: QuoteRow[]
}

const UNAVAILABLE = "The quote check is not available right now. Try again in a moment."
const OFFLINE = "The quote check is not available in offline demo mode: there is no database."

function AddQuoteForm({ onDone }: { onDone: () => void }) {
  const [reference, setReference] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [amount, setAmount] = useState("")
  const [cost, setCost] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await postJson(
      "/api/kulsan/quotes",
      { reference, customerName, amountExclTax: Number(amount), directCost: Number(cost) },
      "The quote could not be saved. Try again in a moment.",
    )
    setBusy(false)
    if (!res.ok) return setError(res.message)
    setReference("")
    setCustomerName("")
    setAmount("")
    setCost("")
    onDone()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Add a quote</CardTitle>
        <CardDescription>Entered by hand. The margin is computed by the code, never by the AI.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_1fr_1fr_auto] lg:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="quote-ref">Reference</Label>
            <Input id="quote-ref" required maxLength={60} placeholder="Q-2026-015" value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-customer">Customer</Label>
            <Input id="quote-customer" required maxLength={120} placeholder="Acme" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-amount">Amount excl. tax (€)</Label>
            <Input id="quote-amount" required type="number" inputMode="decimal" min={0.01} step="0.01" placeholder="1000" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-cost">Direct cost (€)</Label>
            <Input id="quote-cost" required type="number" inputMode="decimal" min={0} step="0.01" placeholder="670" value={cost} onChange={(e) => setCost(e.target.value)} />
          </div>
          <Button type="submit" disabled={busy} className="sm:col-span-2 lg:col-span-1">
            {busy ? "Adding…" : "Add and check"}
          </Button>
        </form>
        <p aria-live="polite" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      </CardContent>
    </Card>
  )
}

function Figure({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-mono tabular-nums", strong ? "text-lg font-semibold" : "font-medium")}>{value}</dd>
    </div>
  )
}

async function fetchData(): Promise<Loaded<QuotesData>> {
  const res = await requestJson<QuotesData>("/api/kulsan/quotes", undefined, UNAVAILABLE)
  return res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.status === 503 ? OFFLINE : res.message }
}

export default function QuotesPage() {
  usePageTitle("Quote check")
  const [state, setState] = useState<Loaded<QuotesData>>({ status: "loading" })

  const load = useCallback(async () => setState(await fetchData()), [])

  useEffect(() => {
    let cancelled = false
    fetchData().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const data = state.status === "ready" ? state.data : null

  return (
    <div className="space-y-6">
      <PageHeader title="Quote check" description="Every quote is checked live against the active minimum margin rule.">
        {data && (
          <Badge variant={data.rule ? "default" : "outline"} className="w-fit gap-1.5 px-3 py-1 text-sm">
            <ShieldCheck className="size-4" aria-hidden="true" />
            {data.rule ? `Checked against rule v${data.rule.version} · ${data.rule.value} %` : "No active rule yet"}
          </Badge>
        )}
      </PageHeader>

      {state.status === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the quotes…
        </p>
      )}
      {state.status === "error" && <StateCard icon={Calculator} message={state.message} />}

      {data && (
        <>
          {!data.rule && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                <p className="text-muted-foreground">No margin rule is active, so quotes get no verdict. Propose one and have it approved.</p>
                <Button asChild size="sm" variant="outline">
                  <Link href="/dashboard/rules">Open Company rules</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          <AddQuoteForm onDone={load} />

          {data.quotes.length === 0 ? (
            <StateCard icon={Calculator} title="No quote yet" message="Add a quote above to see its margin and verdict." />
          ) : (
            <ul className="grid gap-3">
              {data.quotes.map((q) => (
                <li key={q.id}>
                  <Card>
                    <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold">
                          {q.reference} · {q.customerName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Added <time dateTime={q.createdAt}>{formatDate(q.createdAt)}</time>
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                        <Figure label="Amount excl. tax" value={`${euros.format(q.amountExclTax)} €`} />
                        <Figure label="Direct cost" value={`${euros.format(q.directCost)} €`} />
                        <Figure label="Gross margin" value={`${q.margin} %`} strong />
                        <Figure label="Threshold" value={q.threshold === null ? "None" : `${q.threshold} % · v${q.ruleVersion}`} />
                      </dl>
                      <div className="flex flex-col items-start gap-1 md:items-end">
                        <VerdictBadge verdict={q.verdict} className="text-sm" />
                        {q.ruleVersion !== null && (
                          <span className="text-xs text-muted-foreground">
                            Checked against rule v{q.ruleVersion} · {q.threshold} %
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
