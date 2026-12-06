"use client"

import { useCallback, useEffect, useState } from "react"
import { Check, Clock, History, MessageSquareWarning, Scale, ShieldCheck, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
  harnessVersion: string
  canApprove: boolean
  canPropose: boolean
}

const UNAVAILABLE = "The company rules are not available right now. Try again in a moment."
const OFFLINE = "Company rules are not available in offline demo mode: there is no database."

function StatusBadge({ status }: { status: RuleView["status"] }) {
  const styles: Record<RuleView["status"], string> = {
    active: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
    archived: "bg-muted text-muted-foreground",
    rejected: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
    changes_requested: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  }
  const labels: Record<RuleView["status"], string> = { active: "Active", pending: "Pending", archived: "Archived", rejected: "Rejected", changes_requested: "Changes requested" }
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", styles[status])}>{labels[status]}</span>
}

function ProposeForm({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState<RuleKey>("min_gross_margin")
  const [label, setLabel] = useState(RULE_LABELS.min_gross_margin)
  const [value, setValue] = useState("")
  const [justification, setJustification] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const res = await postJson<{ rule: { id: string } }>("/api/kulsan/rules", { key, label, value: Number(value), justification }, "The rule could not be saved. Try again in a moment.")
    setBusy(false)
    if (!res.ok) return setMessage({ ok: false, text: res.message })
    setValue("")
    setJustification("")
    setMessage({ ok: true, text: "Rule proposed. It has no effect until an authorized approver approves it." })
    onDone()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Propose a rule</CardTitle>
        <CardDescription>A simple form, no chat. Nothing changes until the rule is approved.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rule-key">Rule</Label>
            <select
              id="rule-key"
              value={key}
              onChange={(e) => {
                const k = e.target.value as RuleKey
                setKey(k)
                setLabel(RULE_LABELS[k])
              }}
              className={fieldClass}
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
              <Label htmlFor="rule-label">Label</Label>
              <Input id="rule-label" required maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-value">Value (%)</Label>
              <Input id="rule-value" required type="number" inputMode="decimal" min={0} max={100} step="0.1" placeholder="35" value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rule-justification">Justification</Label>
            <Textarea
              id="rule-justification"
              required
              maxLength={2000}
              rows={3}
              placeholder="Why this threshold? E.g. raw material prices went up 8 % this quarter."
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button type="submit" disabled={busy}>
              {busy ? "Sending…" : "Propose for approval"}
            </Button>
            <p aria-live="polite" className={cn("text-sm", message?.ok ? "text-green-700 dark:text-green-400" : "text-destructive")}>
              {message?.text}
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function PendingList({ rules, canApprove, onDone }: { rules: RuleView[]; canApprove: boolean; onDone: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [commentFor, setCommentFor] = useState<string | null>(null)
  const [comment, setComment] = useState("")

  async function requestChanges(id: string, revision: number) {
    setBusyId(id)
    setError(null)
    const res = await postJson(`/api/kulsan/rules/${id}/request-changes`, { comment, revision }, "The decision could not be saved. Try again in a moment.")
    setBusyId(null)
    if (!res.ok) return setError(res.message)
    setCommentFor(null)
    setComment("")
    onDone()
  }

  async function decide(id: string, revision: number, action: "approve" | "reject") {
    setBusyId(id)
    setError(null)
    const res = await postJson(`/api/kulsan/rules/${id}/${action}`, { revision }, "The decision could not be saved. Try again in a moment.")
    setBusyId(null)
    if (!res.ok) return setError(res.message)
    onDone()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Waiting for approval</CardTitle>
        <CardDescription>{canApprove ? "You are an authorized approver." : "Only an authorized approver can decide. Pending rules have no effect."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {rules.length === 0 && <p className="text-sm text-muted-foreground">No rule is waiting for approval.</p>}
        {rules.map((r) => (
          <div key={r.id} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                {r.label} {r.value} {r.unit}
              </p>
              <StatusBadge status="pending" />
            </div>
            <p className="text-sm leading-6 text-muted-foreground">{r.justification}</p>
            <p className="text-xs text-muted-foreground">
              Proposed by {r.proposedBy} on <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
            </p>
            {canApprove ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" disabled={busyId !== null} onClick={() => decide(r.id, r.revision, "approve")}>
                  <Check aria-hidden="true" />
                  {busyId === r.id ? "Saving…" : "Approve"}
                </Button>
                <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => decide(r.id, r.revision, "reject")}>
                  <X aria-hidden="true" />
                  Reject
                </Button>
                <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => setCommentFor(commentFor === r.id ? null : r.id)}>
                  <MessageSquareWarning aria-hidden="true" />
                  Request changes
                </Button>
              </div>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                <Clock className="size-3.5" aria-hidden="true" />
                Waiting for approval
              </p>
            )}
            {canApprove && commentFor === r.id && (
              <div className="space-y-2">
                <Textarea aria-label="What should change?" required maxLength={1000} rows={3} placeholder="What should the author change?" value={comment} onChange={(e) => setComment(e.target.value)} />
                <Button size="sm" disabled={busyId !== null || !comment.trim()} onClick={() => requestChanges(r.id, r.revision)}>
                  {busyId === r.id ? "Sending…" : "Send back to the author"}
                </Button>
              </div>
            )}
          </div>
        ))}
        <p aria-live="polite" className="text-sm text-destructive">
          {error}
        </p>
      </CardContent>
    </Card>
  )
}

function ChangesRequestedList({ rules, onDone }: { rules: RuleView[]; onDone: () => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [label, setLabel] = useState("")
  const [value, setValue] = useState("")
  const [justification, setJustification] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function startEdit(r: RuleView) {
    setEditing(r.id)
    setLabel(r.label)
    setValue(String(r.value))
    setJustification(r.justification)
    setError(null)
  }

  async function resubmit(e: React.FormEvent, id: string) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await postJson(`/api/kulsan/rules/${id}/resubmit`, { label, value: Number(value), justification }, "The rule could not be saved. Try again in a moment.")
    setBusy(false)
    if (!res.ok) return setError(res.message)
    setEditing(null)
    onDone()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Sent back for changes</CardTitle>
        <CardDescription>A reviewer asked for changes. The author edits the rule and sends it again; it has no effect meanwhile.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {rules.map((r) => (
          <div key={r.id} className="space-y-2 rounded-xl border border-orange-200 bg-orange-50/60 p-4 dark:border-orange-900/50 dark:bg-orange-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                {r.label} {r.value} {r.unit}
              </p>
              <StatusBadge status="changes_requested" />
            </div>
            <p className="text-sm leading-6 text-muted-foreground">{r.justification}</p>
            <p className="rounded-lg bg-background/70 p-3 text-sm">
              <span className="font-medium">{r.reviewedBy ?? "A reviewer"}:</span> {r.reviewerComment}
            </p>
            <p className="text-xs text-muted-foreground">Proposed by {r.proposedBy}</p>
            {r.mine && editing !== r.id && (
              <Button size="sm" onClick={() => startEdit(r)}>
                Edit and resubmit
              </Button>
            )}
            {r.mine && editing === r.id && (
              <form onSubmit={(e) => resubmit(e, r.id)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                  <Input aria-label="Label" required maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
                  <Input aria-label="Value (%)" required type="number" inputMode="decimal" min={0} max={100} step="0.1" value={value} onChange={(e) => setValue(e.target.value)} />
                </div>
                <Textarea aria-label="Justification" required maxLength={2000} rows={3} value={justification} onChange={(e) => setJustification(e.target.value)} />
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? "Sending…" : "Resubmit for approval"}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
            {!r.mine && <p className="text-xs text-muted-foreground">Waiting for {r.proposedBy} to edit it.</p>}
          </div>
        ))}
        <p aria-live="polite" className="text-sm text-destructive">
          {error}
        </p>
      </CardContent>
    </Card>
  )
}

function ActiveRuleCard({ rule, harnessVersion }: { rule: RuleView | undefined; harnessVersion: string }) {
  if (!rule) {
    return (
      <StateCard icon={Scale} title="No active rule yet" message="Quotes are not checked against any margin until a proposed rule is approved. My Kulsan will say that no rule is active." />
    )
  }
  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Active rule</p>
          <p className="text-2xl font-bold tracking-tight sm:text-3xl">
            {rule.label} {rule.value} {rule.unit}
          </p>
          <p className="text-sm text-muted-foreground">
            Approved by {rule.approvedBy ?? "an approver"}
            {rule.approvedAt && (
              <>
                {" on "}
                <time dateTime={rule.approvedAt}>{formatDate(rule.approvedAt)}</time>
              </>
            )}
            {" · "}
            {rule.justification}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge className="px-3 py-1 text-sm">Rule v{rule.version}</Badge>
          <Badge variant="outline" className="px-3 py-1 text-sm">
            Harness {harnessVersion}
          </Badge>
        </div>
      </CardContent>
    </Card>
  )
}

function Timeline({ history }: { history: RuleView[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <History className="size-4" aria-hidden="true" />
          Version history
        </CardTitle>
        <CardDescription>Each approval creates a new version and archives the previous one.</CardDescription>
      </CardHeader>
      <CardContent>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No version approved yet.</p>
        ) : (
          <ol className="relative space-y-5 border-l border-border pl-6">
            {history.map((r) => (
              <li key={r.id} className="relative">
                <span
                  aria-hidden="true"
                  className={cn("absolute -left-[31px] top-1 size-3.5 rounded-full border-2 border-background", r.status === "active" ? "bg-primary" : "bg-muted-foreground/40")}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold">v{r.version}</span>
                  <span className="font-medium">
                    {r.label} {r.value} {r.unit}
                  </span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Proposed by {r.proposedBy}
                  {r.approvedAt && (
                    <>
                      {" · Approved by "}
                      {r.approvedBy ?? "an approver"} on <time dateTime={r.approvedAt}>{formatDate(r.approvedAt)}</time>
                    </>
                  )}
                  {r.archivedAt && (
                    <>
                      {" · Archived "}
                      <time dateTime={r.archivedAt}>{formatDate(r.archivedAt)}</time>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

async function fetchData(): Promise<Loaded<RulesData>> {
  const res = await requestJson<RulesData>("/api/kulsan/rules", undefined, UNAVAILABLE)
  return res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.status === 503 ? OFFLINE : res.message }
}

export default function RulesPage() {
  usePageTitle("Company rules")
  const [state, setState] = useState<Loaded<RulesData>>({ status: "loading" })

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
      <PageHeader title="Company rules" description="The harness: business rules proposed by the team, active only once an authorized approver approves them.">
        {data && (
          <Badge variant="outline" className="w-fit gap-1.5 px-3 py-1 text-sm">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Harness {data.harnessVersion}
          </Badge>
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
          <ActiveRuleCard rule={data.active.find((r) => r.key === "min_gross_margin")} harnessVersion={data.harnessVersion} />
          <div className="grid gap-6 lg:grid-cols-2">
            {data.canPropose ? (
              <ProposeForm onDone={load} />
            ) : (
              <StateCard icon={Scale} message="Your role can read the company rules but cannot propose one." />
            )}
            <PendingList rules={data.pending} canApprove={data.canApprove} onDone={load} />
          </div>
          {data.changesRequested.length > 0 && <ChangesRequestedList rules={data.changesRequested} onDone={load} />}
          <Timeline history={data.history} />
          {data.rejected.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Rejected proposals</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {data.rejected.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2">
                      <StatusBadge status="rejected" />
                      <span>
                        {r.label} {r.value} {r.unit}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        proposed by {r.proposedBy} on <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
