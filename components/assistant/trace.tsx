"use client"

import { useId, useState } from "react"
import { AlertTriangle, BookOpen, ChevronRight, Database, Scale } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ReaderDoc, TraceRef, TraceStep } from "@/lib/kulsan/types"

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`

export function traceSummary(steps: TraceStep[]) {
  const refs = new Map(steps.flatMap((s) => s.refs).map((r) => [r.id, r]))
  const rules = [...refs.values()].filter((r) => r.kind === "rule").length
  const sources = refs.size - rules
  const agents = new Set(steps.map((s) => s.agentId)).size
  return ["Used " + plural(agents, "agent"), sources > 0 && plural(sources, "source"), rules > 0 && plural(rules, "rule")].filter(Boolean).join(" · ")
}

export function docLabel(doc: ReaderDoc) {
  switch (doc.type) {
    case "knowledge":
      return doc.item.title
    case "rule":
      return `${doc.rule.label} ${doc.rule.value} ${doc.rule.unit} (v${doc.rule.version})`
    case "sheet":
      return doc.title
    case "contradiction":
      return doc.topic
  }
}

const REF_ICON: Record<ReaderDoc["type"], typeof BookOpen> = { knowledge: BookOpen, rule: Scale, sheet: Database, contradiction: AlertTriangle }

export function DocChip({ doc, onOpen }: { doc: Pick<TraceRef, "id" | "kind" | "label" | "unavailable">; onOpen: (id: string) => void }) {
  const Icon = REF_ICON[doc.kind]
  if (doc.unavailable) {
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-dashed border-border px-2 py-1 text-xs text-muted-foreground">
        <Icon className="h-3 w-3 shrink-0" aria-hidden />
        <span className="truncate">{doc.label}</span>
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(doc.id)}
      title={doc.label}
      className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1 text-xs text-foreground/80 transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
    >
      <Icon className="h-3 w-3 shrink-0 text-primary" aria-hidden />
      <span className="truncate">{doc.label}</span>
    </button>
  )
}

/** Collapsed to one line by default; each step is a real tool call returned by the server. */
export function AgentTrace({ steps, onOpen }: { steps: TraceStep[]; onOpen: (docId: string) => void }) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  return (
    <div className="mb-3 text-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={listId}
        className="inline-flex cursor-pointer items-center gap-1 rounded-md py-0.5 pr-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ChevronRight className={cn("h-3.5 w-3.5 transition-transform motion-reduce:transition-none", open && "rotate-90")} aria-hidden />
        {traceSummary(steps)}
      </button>
      {open && (
        <ol id={listId} className="mt-2 space-y-2.5 border-l border-border pl-3.5 animate-in fade-in duration-200 motion-reduce:animate-none">
          {steps.map((step, i) => (
            <li key={i} className="space-y-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
                <span className="font-medium text-foreground">{step.agent}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{step.tool}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{step.durationMs} ms</span>
              </p>
              <p className="text-[13px] leading-5 text-foreground/80">{step.input}</p>
              <p className={cn("text-[13px] leading-5", step.failed ? "text-destructive" : "text-muted-foreground")}>{step.result}</p>
              {step.refs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {step.refs.map((ref) => (
                    <DocChip key={ref.id} doc={ref} onOpen={onOpen} />
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
