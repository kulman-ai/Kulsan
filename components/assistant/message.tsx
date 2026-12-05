"use client"

import { Fragment } from "react"
import type { ReactNode } from "react"
import { Copy, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { SKILLS, formatSize } from "./mock-brain"
import type { Attachment, Message, Source } from "./types"

function renderInline(text: string, sources: Source[] | undefined, onCite: (id: number) => void): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const match = part.match(/^\[(\d+)\]$/)
    const source = match ? sources?.find((s) => s.id === Number(match[1])) : undefined
    if (!source) return <Fragment key={i}>{part}</Fragment>
    return (
      <button
        key={i}
        type="button"
        onClick={() => onCite(source.id)}
        title={`${source.title} · ${source.author}`}
        className="mx-0.5 inline-flex h-4 min-w-4 cursor-pointer items-center justify-center rounded-sm bg-primary/15 px-1 align-[0.15em] font-mono text-[10px] font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-primary"
      >
        {source.id}
      </button>
    )
  })
}

function Prose({ text, sources, onCite }: { text: string; sources?: Source[]; onCite: (id: number) => void }) {
  return (
    <div className="space-y-3 text-[15px] leading-7 text-foreground/90">
      {text.split("\n\n").map((block, i) => {
        const lines = block.split("\n")
        const bullets = lines.filter((l) => l.startsWith("- "))
        if (bullets.length === 0) return <p key={i}>{renderInline(block, sources, onCite)}</p>
        const intro = lines.find((l) => !l.startsWith("- "))
        return (
          <div key={i}>
            {intro && <p>{renderInline(intro, sources, onCite)}</p>}
            <ul className="mt-1.5 space-y-1">
              {bullets.map((b, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="mt-[11px] h-1 w-1 shrink-0 rounded-full bg-primary" />
                  <span>{renderInline(b.slice(2), sources, onCite)}</span>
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
        <a key={a.id} href={a.previewUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-primary">
          {/* Local object URL: next/image cannot optimise blob: sources. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.previewUrl} alt={a.name} className="h-28 w-28 object-cover" />
        </a>
      ))}
      {files.map((a) => (
        <span key={a.id} className="inline-flex max-w-60 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm">
          <FileText className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">{a.name}</span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{formatSize(a.size)}</span>
        </span>
      ))}
    </div>
  )
}

export function AssistantMessage({ message, streaming, highlighted, onCite }: {
  message: Message
  streaming: boolean
  highlighted: number | null
  onCite: (id: number) => void
}) {
  const done = message.shown >= message.text.length

  const copy = async () => {
    await navigator.clipboard.writeText(message.text.replace(/\s?\[\d+\]/g, ""))
    notify.success("Answer copied.")
  }

  return (
    <article className="group animate-in fade-in slide-in-from-bottom-1 duration-300">
      {message.followUp && done && (
        <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-primary">Question for you</p>
      )}
      <Prose text={message.text.slice(0, message.shown)} sources={message.sources} onCite={onCite} />
      {streaming && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-primary" aria-hidden />}

      {done && message.sources && message.sources.length > 0 && (
        <ol className="mt-4 space-y-1 border-l-2 border-border pl-3">
          {message.sources.map((s) => (
            <li
              key={s.id}
              className={cn(
                "flex items-baseline gap-2 rounded-sm font-mono text-xs text-muted-foreground transition-colors",
                highlighted === s.id && "bg-primary/10 text-foreground",
              )}
            >
              <span className="font-semibold text-primary">{s.id}</span>
              <span className="text-foreground/80">{s.title}</span>
              <span>· {s.author}</span>
            </li>
          ))}
        </ol>
      )}

      {done && (
        <div className="mt-2 flex h-7 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" onClick={copy}>
            <Copy className="h-3.5 w-3.5" />
            Copy
          </Button>
        </div>
      )}
    </article>
  )
}

export function UserMessage({ message }: { message: Message }) {
  const skill = SKILLS.find((s) => s.id === message.skill)
  return (
    <div className="flex flex-col items-end gap-2 animate-in fade-in slide-in-from-bottom-1 duration-200">
      {message.attachments && message.attachments.length > 0 && (
        <AttachmentList attachments={message.attachments} className="max-w-[85%] justify-end" />
      )}
      {(message.text || skill) && (
        <div className="max-w-[85%] rounded-lg border border-border bg-muted/60 px-4 py-2.5 text-[15px] leading-6">
          {skill && (
            <span className="mb-1 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-primary">
              <skill.icon className="h-3 w-3" />
              {skill.name}
            </span>
          )}
          {message.text && <p className="whitespace-pre-wrap">{message.text}</p>}
        </div>
      )}
    </div>
  )
}
