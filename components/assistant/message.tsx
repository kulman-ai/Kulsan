"use client"

import { Fragment, useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { Check, Copy, FileText, LifeBuoy, Pencil, RotateCcw, Sparkles, Undo2, X } from "lucide-react"
import { formatDate } from "@/components/harness/shared"
import { Button } from "@/components/ui/button"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import type { ReaderDoc } from "@/lib/kulsan/types"
import { ChartCard } from "./chart-card"
import { SKILLS, formatSize } from "./mock-brain"
import { StatusPill } from "./reader"
import { AgentTrace, DocChip, docLabel } from "./trace"
import type { Attachment, DraftCard, Message, Source } from "./types"

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm", className)} aria-hidden>
      <Sparkles className="h-3.5 w-3.5" />
    </span>
  )
}

function Caret() {
  return <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[0.2em] animate-pulse bg-primary motion-reduce:animate-none" aria-hidden />
}

function renderInline(text: string, sources: Source[] | undefined, onCite?: (id: number) => void): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const match = part.match(/^\[(\d+)\]$/)
    const source = match ? sources?.find((s) => s.id === Number(match[1])) : undefined
    if (!source) return <Fragment key={i}>{part}</Fragment>
    if (!onCite) {
      return <span key={i} title={source.title} className="mx-0.5 rounded-md bg-primary/15 px-1 font-mono text-xs font-semibold text-primary">[{source.id}]</span>
    }
    return (
      <button
        key={i}
        type="button"
        onClick={() => onCite(source.id)}
        title={`${source.title} · ${source.author}`}
        aria-label={`Source ${source.id}: ${source.title}`}
        className="mx-0.5 inline-flex h-[18px] min-w-[18px] cursor-pointer items-center justify-center rounded-md bg-primary/15 px-1 align-[0.12em] font-mono text-[10px] font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
      >
        {source.id}
      </button>
    )
  })
}

function Prose({ text, sources, onCite, caret }: { text: string; sources?: Source[]; onCite?: (id: number) => void; caret?: boolean }) {
  const blocks = text.split("\n\n")
  return (
    <div className="space-y-4 text-[15px] leading-7 text-foreground">
      {blocks.map((block, i) => {
        const last = i === blocks.length - 1
        const lines = block.split("\n")
        const bullets = lines.filter((l) => l.startsWith("- "))
        if (bullets.length === 0) {
          return (
            <p key={i}>
              {renderInline(block, sources, onCite)}
              {caret && last && <Caret />}
            </p>
          )
        }
        const intro = lines.find((l) => !l.startsWith("- "))
        return (
          <div key={i}>
            {intro && <p>{renderInline(intro, sources, onCite)}</p>}
            <ul className="mt-2 space-y-1.5">
              {bullets.map((b, j) => (
                <li key={j} className="flex gap-3">
                  <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                  <span>
                    {renderInline(b.slice(2), sources, onCite)}
                    {caret && last && j === bullets.length - 1 && <Caret />}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

export function AttachmentList({ attachments, className }: { attachments: Attachment[]; className?: string }) {
  const images = attachments.filter((a) => a.previewUrl)
  const files = attachments.filter((a) => !a.previewUrl)
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {images.map((a) => (
        <a
          key={a.id}
          href={a.previewUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${a.name}`}
          className="block cursor-pointer overflow-hidden rounded-xl border border-border shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {/* Local object URL: next/image cannot optimise blob: sources. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.previewUrl} alt={a.name} className="h-20 w-20 object-cover" />
        </a>
      ))}
      {files.map((a) => (
        <span key={a.id} className="inline-flex max-w-60 items-center gap-2.5 rounded-xl border border-border bg-background py-1.5 pl-1.5 pr-3 text-sm shadow-xs">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <FileText className="h-4 w-4 text-primary" />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-medium">{a.name}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{formatSize(a.size)}</span>
          </span>
        </span>
      ))}
    </div>
  )
}

export function AssistantMessage({ message, streaming, isLast, highlighted, onCite, onOpenDoc, docs, card, ignoredTitle, onValidate, onIgnore, onUndo, onOpenCard, onRetry }: {
  message: Message
  streaming: boolean
  isLast: boolean
  highlighted: number | null
  onCite?: (id: number) => void
  onOpenDoc: (docId: string) => void
  docs: Record<string, ReaderDoc>
  /** Memory proposal this answer created or completed, when it still exists. */
  card?: DraftCard
  /** Title of the proposal ignored a moment ago, while Undo is possible. */
  ignoredTitle?: string
  onValidate: () => void
  onIgnore: () => void
  onUndo: () => void
  /** Opens the proposal in the right panel, in edit mode when asked. */
  onOpenCard: (edit: boolean) => void
  onRetry?: () => void
}) {
  const done = message.shown >= message.text.length
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current)
  }, [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text.replace(/\s?\[\d+\]/g, ""))
      setCopied(true)
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
      copiedTimer.current = setTimeout(() => setCopied(false), 1500)
    } catch {
      notify.error("Could not copy the answer.")
    }
  }

  return (
    <article className="group flex gap-3 animate-in fade-in slide-in-from-bottom-1 duration-300 motion-reduce:animate-none sm:gap-4">
      <BrandMark className="mt-0.5" />
      <div className="min-w-0 flex-1">
        {message.trace && message.trace.length > 0 && <AgentTrace steps={message.trace} onOpen={onOpenDoc} />}
        {message.followUp && done && (
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
            Question for you
          </p>
        )}
        <Prose text={message.text.slice(0, message.shown)} sources={message.sources} onCite={onCite} caret={streaming} />
        {done && message.charts?.map((chart, i) => <ChartCard key={i} chart={chart} />)}

        {done && !message.diagnostic && onCite && message.sources && message.sources.length > 0 && (
          <ol className="mt-4 flex flex-wrap gap-1.5" aria-label="Sources">
            {message.sources.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onCite(s.id)}
                  className={cn(
                    "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary",
                    highlighted === s.id && "border-primary/50 bg-primary/10 text-foreground",
                  )}
                >
                  <span className="font-mono font-semibold text-primary">{s.id}</span>
                  <span className="truncate">{s.title}</span>
                  <span className="shrink-0 opacity-70">· {s.author}</span>
                </button>
              </li>
            ))}
          </ol>
        )}

        {done && message.diagnostic && (
          <div className="mt-5 space-y-4 rounded-xl border border-border bg-background p-4 text-sm">
            <div>
              <h3 className="font-semibold">Sources</h3>
              {message.sources?.length ? (
                <ol className="mt-2 space-y-1">
                  {message.sources.map((source) => (
                    <li key={source.id}>
                      <span className="font-mono text-xs text-primary">[{source.id}]</span>{" "}
                      {source.title}{" "}
                      <span className="text-muted-foreground">
                        · {[source.label, source.author, source.date ? formatDate(source.date) : null].filter(Boolean).join(" · ")}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : <p className="mt-1 text-muted-foreground">No source was cited.</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="font-semibold">Missing data</h3>
                {message.diagnostic.missingData.length ? (
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {message.diagnostic.missingData.map((item, index) => <li key={index}>{item}</li>)}
                  </ul>
                ) : <p className="mt-1 text-muted-foreground">No missing data was flagged.</p>}
              </div>
              <div>
                <h3 className="font-semibold">Suggested actions</h3>
                {message.diagnostic.actions.length ? (
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    {message.diagnostic.actions.map((item, index) => <li key={index}>{item}</li>)}
                  </ol>
                ) : <p className="mt-1 text-muted-foreground">No action was suggested.</p>}
              </div>
            </div>
          </div>
        )}

        {done && !message.trace && message.docIds && message.docIds.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Documents">
            {message.docIds.flatMap((id) => (docs[id] ? [<DocChip key={id} doc={{ id, kind: docs[id].type, label: docLabel(docs[id]) }} onOpen={onOpenDoc} />] : []))}
          </div>
        )}

        {done && message.handover && (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs leading-5 text-muted-foreground">
            <LifeBuoy className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden />
            Only you know how &ldquo;{message.handover}&rdquo; works. Think about who could take it over.
          </p>
        )}

        {done && card && (
          <div className="mt-4 rounded-xl border border-primary/30 bg-background p-3 animate-in fade-in duration-300 motion-reduce:animate-none">
            <StatusPill shared={card.status === "shared"} />
            <button
              type="button"
              onClick={() => onOpenCard(false)}
              className="mt-2 block w-full cursor-pointer text-left text-sm font-semibold leading-snug hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              {card.title}
            </button>
            <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground">{card.fields.map((f) => f.value).join(" · ")}</p>
            {card.status === "proposed" && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" onClick={onValidate}>
                  <Check className="h-4 w-4" />
                  Validate
                </Button>
                <Button size="sm" variant="outline" onClick={() => onOpenCard(true)} aria-label={`Edit the card ${card.title}`}>
                  <Pencil className="h-4 w-4" />
                  Edit
                </Button>
                <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground" onClick={onIgnore} aria-label={`Ignore the card ${card.title}`} title="Ignore: nothing is shared">
                  <X className="h-4 w-4" />
                  Ignore
                </Button>
              </div>
            )}
          </div>
        )}

        {done && !card && ignoredTitle && (
          <div role="status" className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2 text-xs animate-in fade-in duration-200 motion-reduce:animate-none">
            <span className="min-w-0 truncate text-muted-foreground">Ignored &ldquo;{ignoredTitle}&rdquo;. Nothing was shared.</span>
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          </div>
        )}

        {done && (
          <div
            className={cn(
              "-ml-2 mt-2 flex h-8 items-center gap-0.5 transition-opacity",
              isLast ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100",
            )}
          >
            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={copy} aria-label={copied ? "Copied" : "Copy answer"} title="Copy">
              {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
            </Button>
            {onRetry && (
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={onRetry} aria-label="Retry this answer" title="Retry">
                <RotateCcw className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

export function UserMessage({ message }: { message: Message }) {
  const skill = SKILLS.find((s) => s.id === message.skill)
  return (
    <div className="flex flex-col items-end gap-2 animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none">
      {message.attachments && message.attachments.length > 0 && (
        <AttachmentList attachments={message.attachments} className="max-w-[80%] justify-end" />
      )}
      {(message.text || skill) && (
        <div className="max-w-[80%] rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-[15px] leading-7 text-secondary-foreground">
          {skill && (
            <span className="mb-0.5 flex items-center gap-1.5 text-xs font-medium text-primary">
              <skill.icon className="h-3 w-3" />
              {skill.name}
            </span>
          )}
          {message.text && <p className="whitespace-pre-wrap break-words">{message.text}</p>}
        </div>
      )}
    </div>
  )
}
