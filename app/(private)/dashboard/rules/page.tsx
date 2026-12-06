"use client"

import { useCallback, useEffect, useState } from "react"
import { Check, Clock, MessageSquareWarning, Plus, Scale, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { fieldClass, formatDate, PageHeader, postJson, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import type { RuleView } from "@/lib/kulsan/harness"
import { RULE_KEYS, RULE_LABELS, type RuleKey } from "@/lib/kulsan/rules"
import { cn } from "@/lib/utils"

interface RulesData {
  pending: RuleView[]
  changesRequested: RuleView[]
  active: RuleView[]
  history: RuleView[]
  rejected: RuleView[]
  canApprove: boolean
  canPropose: boolean
}

const UNAVAILABLE = "The company rules are not available right now. Try again in a moment."
const OFFLINE = "Company rules are not available in offline demo mode: there is no database."
const DECISION_ERROR = "The decision could not be saved. Try again in a moment."
const SAVE_ERROR = "The rule could not be saved. Try again in a moment."

const THEMES = ["Discounts & prices", "Payments", "Approvals", "Team"] as const
type Theme = (typeof THEMES)[number]

function themeOf(key: string): Theme {
  if (/pay|invoice|deposit|credit|due/.test(key)) return "Payments"
  if (/approv|sign/.test(key)) return "Approvals"
  if (/team|staff|hours|leave|employee/.test(key)) return "Team"
  return "Discounts & prices"
}

const fmt = (r: Pick<RuleView, "value" | "unit">) => `${r.value} ${r.unit}`

function ProposeForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [key, setKey] = useState<RuleKey>("min_gross_margin")
  const [label, setLabel] = useState(RULE_LABELS.min_gross_margin)
  const [value, setValue] = useState("")
  const [justification, setJustification] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const res = await postJson<{ rule: { id: string } }>("/api/kulsan/rules", { key, label, value: Number(value), justification }, SAVE_ERROR)
    setBusy(false)
    if (!res.ok) return setMessage(res.message)
    onDone()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Propose a rule</CardTitle>
        <CardDescription>Nothing changes until an approver says yes.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rule-key">What is the rule about?</Label>
            <select
              id="rule-key"
              value={key}
              onChange={(e) => {
                const k = e.target.value as RuleKey
                setKey(k)
                setLabel(RULE_LABELS[k])
              }}
              className={cn(fieldClass, "cursor-pointer")}
            >
              {RULE_KEYS.map((k) => (
                <option key={k} value={k}>
                  {RULE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <div className="space-y-1.5">
              <Label htmlFor="rule-label">Rule name</Label>
              <Input id="rule-label" required maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-value">Value (%)</Label>
              <Input id="rule-value" required type="number" inputMode="decimal" min={0} max={100} step="0.1" placeholder="35" value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rule-justification">Why is this needed?</Label>
            <Textarea
              id="rule-justification"
              required
              maxLength={2000}
              rows={3}
              placeholder="E.g. raw material prices went up 8 % this quarter."
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send for approval"}
            </Button>
            <Button type="button" variant="outline" onClick={onCancel}>
              Close
            </Button>
            <p aria-live="polite" className="text-sm text-destructive">
              {message}
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function ApprovedLine({ rule }: { rule: RuleView }) {
  return (
    <>
      Approved by {rule.approvedBy ?? "an approver"}
      {rule.approvedAt && (
        <>
          {" · "}
          <time dateTime={rule.approvedAt}>{formatDate(rule.approvedAt)}</time>
        </>
      )}
      {rule.version !== null && ` · version ${rule.version}`}
    </>
  )
}

function RuleHistory({ versions }: { versions: RuleView[] }) {
  return (
    <ol className="relative ml-1 space-y-4 border-l border-border pl-6">
      {versions.map((r) => (
        <li key={r.id} className="relative">
          <span aria-hidden="true" className={cn("absolute -left-[31px] top-1.5 size-3 rounded-full border-2 border-background", r.status === "active" ? "bg-primary" : "bg-muted-foreground/40")} />
          <p className="text-sm font-medium">
            {fmt(r)}
            {r.status === "active" && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800 dark:bg-green-900/30 dark:text-green-300">Current</span>}
          </p>
          <p className="text-xs text-muted-foreground">
            {r.approvedAt ? (
              <>
                From <time dateTime={r.approvedAt}>{formatDate(r.approvedAt)}</time>
              </>
            ) : (
              "Date unknown"
            )}
            {r.archivedAt && (
              <>
                {" to "}
                <time dateTime={r.archivedAt}>{formatDate(r.archivedAt)}</time>
              </>
            )}
            {" · Approved by "}
            {r.approvedBy ?? "an approver"}
          </p>
          {r.justification && <p className="text-xs text-muted-foreground">Why: {r.justification}</p>}
        </li>
      ))}
    </ol>
  )
}

function ActiveRules({ active, history }: { active: RuleView[]; history: RuleView[] }) {
  const [openId, setOpenId] = useState<string | null>(null)

  if (active.length === 0) {
    return <StateCard icon={Scale} title="No rule yet" message="Nothing is enforced for now. Once a proposed rule is approved, it shows up here." />
  }

  return (
    <div className="space-y-8">
      {THEMES.map((theme) => {
        const rules = active.filter((r) => themeOf(r.key) === theme)
        if (rules.length === 0) return null
        return (
          <section key={theme} aria-labelledby={`theme-${theme}`} className="space-y-3">
            <h2 id={`theme-${theme}`} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {theme}
            </h2>
            <ul className="space-y-3">
              {rules.map((r) => {
                const versions = history.filter((h) => h.key === r.key)
                const open = openId === r.id
                return (
                  <li key={r.id}>
                    <Card>
                      <CardContent className="space-y-3 p-5">
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-controls={`history-${r.id}`}
                          onClick={() => setOpenId(open ? null : r.id)}
                          className="block w-full cursor-pointer space-y-1.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                        >
                          <span className="block text-xl font-bold tracking-tight sm:text-2xl">
                            {r.label}: {fmt(r)}
                          </span>
                          <span className="block text-sm text-muted-foreground">
                            <ApprovedLine rule={r} />
                          </span>
                          {r.justification && <span className="block text-sm text-muted-foreground">Why: {r.justification}</span>}
                          <span className="block text-xs font-medium text-primary">{open ? "Hide history" : "See history"}</span>
                        </button>
                        {open && (
                          <div id={`history-${r.id}`} className="border-t pt-4">
                            <p className="mb-3 text-sm font-semibold">Previous values</p>
                            <RuleHistory versions={versions.length > 0 ? versions : [r]} />
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function ProposedChange({ rule, current }: { rule: RuleView; current: RuleView | undefined }) {
  return (
    <p className="text-lg font-semibold">
      {rule.label}:{" "}
      {current ? (
        <>
          <span className="text-muted-foreground">{fmt(current)}</span>
          <span aria-label="becomes"> → </span>
          {fmt(rule)}
        </>
      ) : (
        <>New rule, {fmt(rule)}</>
      )}
    </p>
  )
}

function WaitingList({ rules, active, canApprove, onDone }: { rules: RuleView[]; active: RuleView[]; canApprove: boolean; onDone: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [commentFor, setCommentFor] = useState<string | null>(null)
  const [comment, setComment] = useState("")
  const [editing, setEditing] = useState<string | null>(null)
  const [label, setLabel] = useState("")
  const [value, setValue] = useState("")
  const [justification, setJustification] = useState("")

  async function send(id: string, path: string, body: unknown, fallback: string) {
    setBusyId(id)
    setError(null)
    const res = await postJson(`/api/kulsan/rules/${id}/${path}`, body, fallback)
    setBusyId(null)
    if (!res.ok) {
      setError(res.message)
      return false
    }
    onDone()
    return true
  }

  async function sendBack(r: RuleView) {
    if (await send(r.id, "request-changes", { comment, revision: r.revision }, DECISION_ERROR)) {
      setCommentFor(null)
      setComment("")
    }
  }

  async function resubmit(e: React.FormEvent, id: string) {
    e.preventDefault()
    if (await send(id, "resubmit", { label, value: Number(value), justification }, SAVE_ERROR)) setEditing(null)
  }

  function startEdit(r: RuleView) {
    setEditing(r.id)
    setLabel(r.label)
    setValue(String(r.value))
    setJustification(r.justification)
    setError(null)
  }

  if (rules.length === 0) return <StateCard icon={Check} message="Nothing is waiting for approval." />

  return (
    <div className="space-y-3">
      {rules.map((r) => {
        const sentBack = r.status === "changes_requested"
        return (
          <Card key={r.id} className={sentBack ? "border-orange-200 dark:border-orange-900/50" : "border-amber-200 dark:border-amber-900/50"}>
            <CardContent className="space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <ProposedChange rule={r} current={active.find((a) => a.key === r.key)} />
                <Badge variant="outline" className={sentBack ? "text-orange-800 dark:text-orange-300" : "text-amber-800 dark:text-amber-300"}>
                  {sentBack ? "Sent back to author" : "Waiting for a decision"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Proposed by {r.proposedBy} on <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
              </p>
              {r.justification && <p className="text-sm text-muted-foreground">Why: {r.justification}</p>}
              {r.reviewerComment && (
                <p className="rounded-lg bg-muted p-3 text-sm">
                  <span className="font-medium">{r.reviewedBy ?? "A reviewer"} says:</span> {r.reviewerComment}
                </p>
              )}

              {!sentBack && canApprove && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busyId !== null} onClick={() => send(r.id, "approve", { revision: r.revision }, DECISION_ERROR)}>
                    <Check aria-hidden="true" />
                    {busyId === r.id ? "Saving…" : "Approve"}
                  </Button>
                  <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => setCommentFor(commentFor === r.id ? null : r.id)}>
                    <MessageSquareWarning aria-hidden="true" />
                    Send back
                  </Button>
                  <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => send(r.id, "reject", { revision: r.revision }, DECISION_ERROR)}>
                    <X aria-hidden="true" />
                    Reject
                  </Button>
                </div>
              )}
              {!sentBack && !canApprove && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                  <Clock className="size-3.5" aria-hidden="true" />
                  An approver has to decide. Until then, the current rule applies.
                </p>
              )}
              {!sentBack && canApprove && commentFor === r.id && (
                <div className="space-y-2">
                  <Textarea aria-label="What should change?" required maxLength={1000} rows={3} placeholder="What should the author change?" value={comment} onChange={(e) => setComment(e.target.value)} />
                  <Button size="sm" disabled={busyId !== null || !comment.trim()} onClick={() => sendBack(r)}>
                    {busyId === r.id ? "Sending…" : "Send back to the author"}
                  </Button>
                </div>
              )}

              {sentBack && r.mine && editing !== r.id && (
                <Button size="sm" onClick={() => startEdit(r)}>
                  Edit and send again
                </Button>
              )}
              {sentBack && r.mine && editing === r.id && (
                <form onSubmit={(e) => resubmit(e, r.id)} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                    <Input aria-label="Rule name" required maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
                    <Input aria-label="Value (%)" required type="number" inputMode="decimal" min={0} max={100} step="0.1" value={value} onChange={(e) => setValue(e.target.value)} />
                  </div>
                  <Textarea aria-label="Why is this needed?" required maxLength={2000} rows={3} value={justification} onChange={(e) => setJustification(e.target.value)} />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={busyId !== null}>
                      {busyId === r.id ? "Sending…" : "Send for approval again"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
              {sentBack && !r.mine && <p className="text-xs text-muted-foreground">Waiting for {r.proposedBy} to edit it.</p>}
            </CardContent>
          </Card>
        )
      })}
      <p aria-live="polite" className="text-sm text-destructive">
        {error}
      </p>
    </div>
  )
}

async function fetchData(): Promise<Loaded<RulesData>> {
  const res = await requestJson<RulesData>("/api/kulsan/rules", undefined, UNAVAILABLE)
  return res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.status === 503 ? OFFLINE : res.message }
}

export default function RulesPage() {
  usePageTitle("Company rules")
  const [state, setState] = useState<Loaded<RulesData>>({ status: "loading" })
  const [showForm, setShowForm] = useState(false)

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
  const waiting = data ? [...data.changesRequested, ...data.pending] : []

  return (
    <div className="space-y-6">
      <PageHeader title="Company rules" description="The rules everyone follows at work, and the changes waiting for approval.">
        {data?.canPropose && !showForm && (
          <Button onClick={() => setShowForm(true)}>
            <Plus aria-hidden="true" />
            Propose a rule
          </Button>
        )}
      </PageHeader>

      {state.status === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the company rules…
        </p>
      )}
      {state.status === "error" && <StateCard icon={Scale} message={state.message} />}

      {data && (
        <>
          {showForm && data.canPropose && (
            <ProposeForm
              onDone={() => {
                setShowForm(false)
                load()
              }}
              onCancel={() => setShowForm(false)}
            />
          )}
          <Tabs defaultValue="active">
            <TabsList>
              <TabsTrigger value="active" className="cursor-pointer">
                Rules everyone follows
              </TabsTrigger>
              <TabsTrigger value="waiting" className="cursor-pointer gap-2">
                Waiting for approval
                {waiting.length > 0 && <Badge className="px-1.5 py-0 text-xs">{waiting.length}</Badge>}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="active" className="pt-4">
              <ActiveRules active={data.active} history={data.history} />
            </TabsContent>
            <TabsContent value="waiting" className="pt-4">
              <WaitingList rules={waiting} active={data.active} canApprove={data.canApprove} onDone={load} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  )
}
