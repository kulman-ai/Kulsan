"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Activity, ArrowRight, BookOpen, Calculator, Coins, FileCheck2, Landmark, Plug, Share2, Sparkles, Wrench } from "lucide-react"
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import type { DashboardData, FinanceBlock } from "@/lib/kulsan/dashboard-meta"

const dayLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })
const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 })
const usd = new Intl.NumberFormat("en-GB", { style: "currency", currency: "USD", maximumFractionDigits: 2 })

function money(amount: number, currency: string | null) {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: currency || "EUR", maximumFractionDigits: 0 }).format(amount)
  } catch {
    return `${Math.round(amount).toLocaleString("en-GB")} ${currency ?? ""}`.trim()
  }
}

// Opens My Kulsan with a skill selected (?skill=) or a finance question prefilled (?q=), never sent automatically.
const AGENT_SHORTCUTS = [
  { href: `/dashboard/assistant?q=${encodeURIComponent("Which customer invoices are overdue, and for how much?")}`, title: "Review my finances", text: "Invoices, quotes and margins, read live from Odoo.", icon: Calculator },
  { href: "/dashboard/assistant?skill=ask-memory", title: "Ask the company memory", text: "Methods, rules and know-how validated by your colleagues.", icon: BookOpen },
  { href: "/dashboard/assistant?skill=document-tool", title: "Document a tool", text: "Turn a tool you built into a shared card.", icon: Wrench },
  { href: "/dashboard/assistant?skill=share-method", title: "Share a method", text: "Write down how you do it so others can reuse it.", icon: Share2 },
] as const

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "warn" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={tone === "warn" ? "mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400" : "mt-1 text-2xl font-semibold"}>{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

function FinanceSection({ finance }: { finance: FinanceBlock }) {
  if (finance.status === "not_connected") {
    return (
      <StateCard icon={Landmark} title="Connect Odoo to see your finances" message="Cash forecast, amounts to collect and quotes in progress come from your Odoo account.">
        <Button asChild size="sm" className="mt-3">
          <Link href="/dashboard/connectors">
            <Plug className="mr-2 h-4 w-4" /> Connect Odoo
          </Link>
        </Button>
      </StateCard>
    )
  }
  if (finance.status === "error") return <StateCard icon={Landmark} title="Finance figures unavailable" message={finance.message} />

  const c = finance.currency
  const data = finance.forecast.map((w) => ({ ...w, label: dayLabel.format(new Date(`${w.week}T00:00:00Z`)), outflowNeg: -w.outflow }))
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Invoiced this month" value={money(finance.invoicedThisMonth, c)} />
        <Kpi label="To collect" value={money(finance.receivable, c)} hint={finance.overdueCount ? `${money(finance.overdueReceivable, c)} overdue (${finance.overdueCount})` : "Nothing overdue"} tone={finance.overdueCount ? "warn" : undefined} />
        <Kpi label="To pay" value={money(finance.payable, c)} hint="Open vendor bills" />
        <Kpi label="Quotes sent" value={String(finance.quotesSent.count)} hint={money(finance.quotesSent.amount, c)} />
      </div>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Cash forecast — next 13 weeks</CardTitle>
          <CardDescription>
            Expected receipts and payments from open Odoo invoices, by due date. The line is the cumulative net flow from today, not your bank balance.
            {!finance.complete && " Only the first 1,000 open invoices are counted."}
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} stackOffset="sign" margin={{ left: 8, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" fontSize={12} tickLine={false} />
              <YAxis fontSize={12} tickLine={false} tickFormatter={(v: number) => compact.format(v)} width={56} />
              <Tooltip formatter={(v, name) => [money(Math.abs(Number(v)), c), String(name)]} />
              <Bar dataKey="inflow" name="Receipts" stackId="flow" fill="hsl(142 60% 45%)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="outflowNeg" name="Payments" stackId="flow" fill="hsl(0 70% 60%)" radius={[0, 0, 3, 3]} />
              <Line dataKey="cumulative" name="Cumulative net" type="monotone" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  )
}

export default function DashboardPage() {
  usePageTitle("Dashboard")
  const router = useRouter()
  const [state, setState] = useState<Loaded<DashboardData>>({ status: "loading" })
  const [question, setQuestion] = useState("")

  useEffect(() => {
    requestJson<DashboardData>("/api/kulsan/dashboard", undefined, "The dashboard is not available right now. Try again in a moment.").then((res) =>
      setState(res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.message }),
    )
  }, [])

  const ask = (e: React.FormEvent) => {
    e.preventDefault()
    const q = question.trim()
    router.push(q ? `/dashboard/assistant?q=${encodeURIComponent(q)}` : "/dashboard/assistant")
  }

  const data = state.status === "ready" ? state.data : null
  const usage = data?.usage.series.map((d) => ({ ...d, label: dayLabel.format(new Date(`${d.date}T00:00:00Z`)) })) ?? []

  return (
    <div className="space-y-6">
      <PageHeader title={data ? `Hello ${data.userName.split(" ")[0]}` : "Dashboard"} description="Your company at a glance, and My Kulsan one click away." />

      <form onSubmit={ask} className="flex gap-2">
        <div className="relative flex-1">
          <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask My Kulsan anything about your company…"
            aria-label="Ask My Kulsan"
            className="h-11 w-full rounded-md border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <Button type="submit" className="h-11">
          Ask <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {AGENT_SHORTCUTS.map(({ href, title, text, icon: Icon }) => (
          <Link key={href} href={href} className="group rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-accent/40">
            <Icon className="h-5 w-5 text-primary" />
            <p className="mt-2 text-sm font-medium">{title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{text}</p>
          </Link>
        ))}
      </div>

      {state.status === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading your dashboard…</p>}
      {state.status === "error" && <StateCard icon={Activity} message={state.message} />}

      {data && (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Finances</h2>
            <FinanceSection finance={data.finance} />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Coins className="h-4 w-4" /> My Kulsan usage — 30 days
                </CardTitle>
                <CardDescription>
                  {compact.format(data.usage.totals.tokens)} tokens · {usd.format(data.usage.totals.costUsd)} · {data.usage.totals.calls} model calls (figures reported by the LiteLLM gateway)
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {data.usage.totals.calls === 0 ? (
                  <p className="pt-16 text-center text-sm text-muted-foreground">No usage yet. Ask My Kulsan a question to get started.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={usage} margin={{ left: 8, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" fontSize={12} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                      <YAxis yAxisId="t" fontSize={12} tickLine={false} tickFormatter={(v: number) => compact.format(v)} width={48} />
                      <YAxis yAxisId="c" orientation="right" fontSize={12} tickLine={false} tickFormatter={(v: number) => usd.format(v)} width={56} />
                      <Tooltip formatter={(v, name) => [name === "Cost" ? usd.format(Number(v)) : compact.format(Number(v)), String(name)]} />
                      <Area yAxisId="t" dataKey="tokens" name="Tokens" type="monotone" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" />
                      <Area yAxisId="c" dataKey="costUsd" name="Cost" type="monotone" stroke="hsl(32 90% 50%)" fill="none" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileCheck2 className="h-4 w-4" /> Latest actions
                </CardTitle>
                <CardDescription>Cards, rules, agents and people in your workspace.</CardDescription>
              </CardHeader>
              <CardContent>
                {data.activity === null ? (
                  <p className="text-sm text-muted-foreground">Your role does not include the activity journal.</p>
                ) : data.activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing yet: validated cards, rule decisions and agent changes will show up here.</p>
                ) : (
                  <ul className="divide-y">
                    {data.activity.map((a) => (
                      <li key={a.id} className="py-2 text-sm">
                        <p>{a.message}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.actor} · {dateTime.format(new Date(a.createdAt))}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                <Button asChild variant="link" size="sm" className="mt-2 px-0">
                  <Link href="/dashboard/activity">
                    Open the full journal <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
