"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { formatDate, PageHeader, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { KIND_LABELS } from "@/components/assistant/api"
import { usePageTitle } from "@/hooks/use-page-title"
import { CATEGORY_LABELS, VISIBILITY_LABELS, type ContributionView, type KnowledgeCategory, type KnowledgeVisibility } from "@/lib/kulsan/knowledge-meta"
import { cn } from "@/lib/utils"

const STATUS: Record<ContributionView["status"], { label: string; style: string }> = {
  proposed: { label: "Waiting for your validation", style: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" },
  validated: { label: "Shared", style: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" },
  archived: { label: "Archived", style: "bg-muted text-muted-foreground" },
}

export default function ContributionsPage() {
  usePageTitle("My contributions")
  const [state, setState] = useState<Loaded<ContributionView[]>>({ status: "loading" })

  useEffect(() => {
    let cancelled = false
    requestJson<{ items: ContributionView[] }>("/api/kulsan/knowledge/contributions", undefined, "Your contributions are not available right now. Try again in a moment.").then((res) => {
      if (!cancelled) setState(res.ok ? { status: "ready", data: res.data.items } : { status: "error", message: res.message })
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader title="My contributions" description="The knowledge cards you proposed and where each one stands.">
        <Button asChild variant="outline" size="sm" className="w-fit">
          <Link href="/dashboard/memory">Company memory</Link>
        </Button>
      </PageHeader>

      {state.status === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading your contributions…</p>}
      {state.status === "error" && <StateCard icon={Sparkles} message={state.message} />}
      {state.status === "ready" && state.data.length === 0 && (
        <StateCard icon={Sparkles} title="No contribution yet" message="Tell My Kulsan about a method, a rule or a tool you use: it proposes a card, and you decide whether to share it.">
          <Button asChild size="sm">
            <Link href="/dashboard/assistant">Open My Kulsan</Link>
          </Button>
        </StateCard>
      )}
      {state.status === "ready" && state.data.length > 0 && (
        <ul className="space-y-3">
          {state.data.map((c) => (
            <li key={c.id}>
              <Card>
                <CardContent className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <h2 className="font-semibold leading-snug">{c.title}</h2>
                    <p className="text-xs text-muted-foreground">
                      {KIND_LABELS[c.kind] ?? "Knowledge"} · {CATEGORY_LABELS[c.category as KnowledgeCategory] ?? c.category} · {VISIBILITY_LABELS[c.visibility as KnowledgeVisibility] ?? c.visibility} · v{c.version} · proposed{" "}
                      <time dateTime={c.createdAt}>{formatDate(c.createdAt)}</time>
                      {c.validatedAt && (
                        <>
                          {" · shared "}
                          <time dateTime={c.validatedAt}>{formatDate(c.validatedAt)}</time>
                        </>
                      )}
                    </p>
                  </div>
                  <span className={cn("w-fit shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS[c.status].style)}>{STATUS[c.status].label}</span>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
