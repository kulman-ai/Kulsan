"use client"

import { Check, FileText, Lock, Users, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { DraftCard } from "./types"

function StatusPill({ status }: { status: DraftCard["status"] }) {
  const shared = status === "shared"
  return (
    <span
      key={status}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium animate-in zoom-in-95 fade-in duration-300",
        shared ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" : "bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200",
      )}
    >
      {shared ? <Users className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
      {shared ? "Shared" : "Private draft"}
    </span>
  )
}

export function CardPanel({ cards, activeId, onSelect, onShare, onDismiss }: {
  cards: DraftCard[]
  activeId: string | null
  onSelect: (id: string) => void
  onShare: (id: string) => void
  onDismiss: (id: string) => void
}) {
  const card = cards.find((c) => c.id === activeId) ?? cards[cards.length - 1]

  if (!card) {
    return (
      <div className="flex h-full flex-col justify-center gap-3 p-6 text-sm text-muted-foreground">
        <FileText className="h-5 w-5" />
        <p className="font-medium text-foreground">No card yet</p>
        <p>When you explain how you work, My Kulsan drafts a knowledge card here. You decide if your company gets to see it.</p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-5 py-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          Knowledge cards · {cards.length}
        </span>
        {cards.length > 1 && (
          <ul className="mt-2 space-y-0.5" aria-label="Cards in this conversation">
            {cards.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  aria-current={c.id === card.id}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary",
                    c.id === card.id && "bg-muted font-medium",
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", c.status === "shared" ? "bg-green-500" : "bg-amber-500")} aria-hidden />
                  <span className="truncate">{c.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div key={card.id} className="flex-1 space-y-5 overflow-y-auto px-5 py-5 animate-in fade-in duration-300">
        <div className="flex items-start justify-between gap-3">
          <h2 className="border-l-[3px] border-primary pl-3 text-lg font-semibold leading-snug">{card.title}</h2>
          <StatusPill status={card.status} />
        </div>

        <dl className="space-y-4">
          {card.fields.map((f) => (
            <div key={f.label + f.value} className="animate-in fade-in slide-in-from-right-2 duration-500">
              <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{f.label}</dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm leading-6">{f.value}</dd>
            </div>
          ))}
          {card.awaiting && (
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{card.awaiting}</dt>
              <dd className="mt-1 text-sm italic text-muted-foreground">Waiting for your answer</dd>
            </div>
          )}
        </dl>

        {card.sources.length > 0 && (
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Built on</p>
            <ul className="mt-2 space-y-1.5">
              {card.sources.map((s) => (
                <li key={s.id} className="flex items-baseline gap-2 text-sm">
                  <span className="font-mono text-xs font-semibold text-primary">{s.id}</span>
                  <span className="truncate">{s.title}</span>
                  <span className="shrink-0 text-muted-foreground">· {s.author}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="border-t border-border p-4">
        {card.status === "shared" ? (
          <p className="text-sm text-muted-foreground">Your colleagues can now find this card in the company memory, with your name as the author.</p>
        ) : (
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => onShare(card.id)} disabled={card.status !== "ready"}>
              <Check className="h-4 w-4" />
              {card.status === "ready" ? "Share with my company" : "Answer the question first"}
            </Button>
            <Button variant="outline" onClick={() => onDismiss(card.id)} aria-label="Dismiss this card">
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
