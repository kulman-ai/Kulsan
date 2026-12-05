"use client"

import { useEffect, useState } from "react"
import { CircleHelp, Compass, ListChecks, Lock, SendHorizontal, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatDate, PageHeader, postJson, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { KIND_LABELS } from "@/components/assistant/api"
import { usePageTitle } from "@/hooks/use-page-title"
import type { LeaderAnswer } from "@/lib/kulsan/types"

const SUGGESTIONS = ["Can we grow our activity by 30 % without hiring?", "Which know-how depends on a single person?", "Are our quotes above the minimum margin?"]
const UNAVAILABLE = "The leader assistant is not available right now. Try again in a moment."
const OFFLINE = "The leader assistant is not available in offline demo mode: there is no database."

type Access = Loaded<{ canApprove: boolean; harnessVersion: string }>
type Answer = { status: "idle" } | { status: "busy" } | { status: "ready"; data: LeaderAnswer; question: string } | { status: "error"; message: string }

function AnswerView({ data, question }: { data: LeaderAnswer; question: string }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">Diagnosis</CardTitle>
            <Badge variant="outline" className="gap-1.5">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Harness {data.harnessVersion}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">&ldquo;{question}&rdquo;</p>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="whitespace-pre-wrap text-[15px] leading-7">{data.message}</p>
          <div>
            <h2 className="mb-2 text-sm font-semibold">Sources</h2>
            {data.sources.length === 0 ? (
              <p className="text-sm text-muted-foreground">No source was cited.</p>
            ) : (
              <ol className="space-y-1.5 text-sm">
                {data.sources.map((s) => (
                  <li key={s.id} className="flex gap-2">
                    <span className="font-mono text-xs leading-5 text-muted-foreground">[{s.n}]</span>
                    <span>
                      <span className="font-medium">{s.title}</span>
                      <span className="text-muted-foreground">
                        {" · "}
                        {KIND_LABELS[s.kind] ?? (s.kind === "odoo" ? "Odoo" : "Knowledge")}
                        {" · "}
                        {s.author}
                        {s.date && ` · ${formatDate(s.date)}`}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleHelp className="size-4" aria-hidden="true" />
              Missing data
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.missingData.length === 0 ? (
              <p className="text-sm text-muted-foreground">No missing data was flagged.</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
                {data.missingData.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="size-4" aria-hidden="true" />
              Suggested actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.actions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No action was suggested.</p>
            ) : (
              <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-6">
                {data.actions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function LeaderPage() {
  usePageTitle("Leader assistant")
  const [access, setAccess] = useState<Access>({ status: "loading" })
  const [question, setQuestion] = useState("")
  const [answer, setAnswer] = useState<Answer>({ status: "idle" })

  useEffect(() => {
    let cancelled = false
    requestJson<{ canApprove: boolean; harnessVersion: string }>("/api/kulsan/rules", undefined, UNAVAILABLE).then((res) => {
      if (cancelled) return
      setAccess(res.ok ? { status: "ready", data: { canApprove: res.data.canApprove, harnessVersion: res.data.harnessVersion } } : { status: "error", message: res.status === 503 ? OFFLINE : res.message })
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function ask(text: string) {
    const q = text.trim()
    if (!q || answer.status === "busy") return
    setAnswer({ status: "busy" })
    const res = await postJson<LeaderAnswer>("/api/kulsan/ask", { message: q, mode: "leader" }, UNAVAILABLE)
    setAnswer(res.ok ? { status: "ready", data: res.data, question: q } : { status: "error", message: res.message })
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Leader assistant" description="A sourced diagnosis from the validated memory, the active rules and Odoo. Unknown figures are named, never invented." />

      {access.status === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          Checking your access…
        </p>
      )}
      {access.status === "error" && <StateCard icon={Compass} message={access.message} />}
      {access.status === "ready" && !access.data.canApprove && (
        <StateCard icon={Lock} title="Reserved to authorized approvers" message="The leader assistant is open to the people who approve company rules. Ask your administrator for access." />
      )}

      {access.status === "ready" && access.data.canApprove && (
        <>
          <Card>
            <CardContent className="space-y-3 p-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void ask(question)
                }}
                className="space-y-3"
              >
                <Label htmlFor="leader-question">Your question</Label>
                <Textarea
                  id="leader-question"
                  rows={3}
                  maxLength={2000}
                  placeholder="Ask about growth, capacity, margins or know-how risks…"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault()
                      void ask(question)
                    }
                  }}
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setQuestion(s)
                          void ask(s)
                        }}
                        disabled={answer.status === "busy"}
                        className="cursor-pointer rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <Button type="submit" disabled={answer.status === "busy" || !question.trim()} className="shrink-0">
                    <SendHorizontal aria-hidden="true" />
                    {answer.status === "busy" ? "Analysing…" : "Ask"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {answer.status === "busy" && (
            <p role="status" className="text-sm text-muted-foreground">
              Reading the company memory and the active rules…
            </p>
          )}
          {answer.status === "error" && <StateCard icon={Compass} message={answer.message} />}
          {answer.status === "ready" && <AnswerView data={answer.data} question={answer.question} />}
          {answer.status === "idle" && (
            <p className="text-sm text-muted-foreground">Current harness: {access.data.harnessVersion}. Every answer lists its sources, the missing data and suggested actions.</p>
          )}
        </>
      )}
    </div>
  )
}
