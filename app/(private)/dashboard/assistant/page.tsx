"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { ArrowUp, PanelRight, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePageTitle } from "@/hooks/use-page-title"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { ImpersonationBanner } from "@/components/admin/impersonation-banner"
import { CardPanel } from "@/components/assistant/card-panel"
import { Composer } from "@/components/assistant/composer"
import { AssistantMessage, UserMessage } from "@/components/assistant/message"
import { ACTIVE_RULE, think } from "@/components/assistant/mock-brain"
import type { Attachment, DraftCard, Message, Skill } from "@/components/assistant/types"

const MAX_FILES = 10
const MAX_FILE_SIZE = 10 * 1024 * 1024

const STARTERS = [
  { label: "Document my Notion quote tool", prompt: "I built a quote tool in Notion that cuts quote preparation time. Can you help me document it?" },
  { label: "Check a 1,000 € quote", prompt: "Check this quote: 1000 € excl. tax, 670 € direct cost" },
  { label: "Improve my quote tool", prompt: "How can I improve my quote tool?" },
]

/** Fills the space left under the dashboard header, whatever banners sit above it. */
function useFitHeight() {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | null>(null)
  useLayoutEffect(() => {
    const update = () => {
      const el = ref.current
      if (el) setHeight(window.innerHeight - el.getBoundingClientRect().top)
    }
    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])
  return { ref, height }
}

export default function AssistantPage() {
  usePageTitle("My Kulsan")
  const { ref: frameRef, height } = useFitHeight()

  const [messages, setMessages] = useState<Message[]>([])
  const [streamingId, setStreamingId] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [input, setInput] = useState("")
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [skill, setSkill] = useState<Skill | null>(null)
  const [cards, setCards] = useState<DraftCard[]>([])
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [cardOpen, setCardOpen] = useState(false)
  const [highlighted, setHighlighted] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const objectUrls = useRef<string[]>([])
  const dragDepth = useRef(0)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, pending])

  useEffect(() => {
    const urls = objectUrls.current
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  // ─── Attachments ───────────────────────────────────────────────────────────

  const addFiles = (files: File[]) => {
    if (files.length === 0) return
    const tooBig = files.filter((f) => f.size > MAX_FILE_SIZE)
    if (tooBig.length > 0) notify.error(`${tooBig.map((f) => f.name).join(", ")}: files must be under 10 MB.`)
    const fitting = files.filter((f) => f.size <= MAX_FILE_SIZE)
    const room = Math.max(MAX_FILES - attachments.length, 0)
    if (fitting.length > room) notify.error(`You can attach up to ${MAX_FILES} files per message.`)
    const added = fitting.slice(0, room).map((f) => {
      const previewUrl = f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined
      if (previewUrl) objectUrls.current.push(previewUrl)
      return { id: crypto.randomUUID(), name: f.name || "Pasted image.png", size: f.size, type: f.type, previewUrl }
    })
    if (added.length > 0) setAttachments((prev) => [...prev, ...added])
  }

  const removeAttachment = (id: string) => setAttachments((prev) => prev.filter((a) => a.id !== id))

  const dragHandlers = {
    onDragEnter: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return
      dragDepth.current += 1
      setDragging(true)
    },
    onDragLeave: () => {
      dragDepth.current = Math.max(dragDepth.current - 1, 0)
      if (dragDepth.current === 0) setDragging(false)
    },
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes("Files")) e.preventDefault()
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)
      addFiles(Array.from(e.dataTransfer.files))
    },
  }

  // ─── Conversation ──────────────────────────────────────────────────────────

  const stream = (id: string, length: number) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, shown: length } : m)))
      return
    }
    setStreamingId(id)
    let shown = 0
    timerRef.current = setInterval(() => {
      shown = Math.min(shown + 4, length)
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, shown } : m)))
      if (shown >= length) {
        if (timerRef.current) clearInterval(timerRef.current)
        setStreamingId(null)
      }
    }, 16)
  }

  const stop = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    setMessages((prev) => prev.map((m) => (m.id === streamingId ? { ...m, text: m.text.slice(0, m.shown) } : m)))
    setStreamingId(null)
  }

  const send = (raw: string, files: Attachment[] = attachments, withSkill: Skill | null = skill) => {
    const text = raw.trim()
    if ((!text && files.length === 0) || pending || streamingId) return
    const drafting = cards.find((c) => c.awaiting)

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text, shown: text.length, attachments: files, skill: withSkill?.id },
    ])
    setInput("")
    setAttachments([])
    setSkill(null)
    setPending(true)

    setTimeout(() => {
      const reply = think({ prompt: text, skill: withSkill?.id, attachments: files, drafting })
      const id = crypto.randomUUID()
      setPending(false)
      setMessages((prev) => [...prev, { id, role: "assistant", text: reply.text, shown: 0, sources: reply.sources, followUp: reply.followUp }])

      if (reply.completeCard && drafting) {
        setCards((prev) => prev.map((c) => (c.id === drafting.id ? reply.completeCard!(c) : c)))
        setActiveCardId(drafting.id)
      } else if (reply.newCard) {
        const cardId = crypto.randomUUID()
        // A new card never overwrites an earlier one: unanswered drafts simply stop waiting.
        setCards((prev) => [...prev.map((c) => (c.awaiting ? { ...c, awaiting: undefined, status: "ready" as const } : c)), { ...reply.newCard!, id: cardId }])
        setActiveCardId(cardId)
      }
      stream(id, reply.text.length)
    }, 700)
  }

  const cite = (id: number) => {
    setHighlighted(id)
    setTimeout(() => setHighlighted((h) => (h === id ? null : h)), 1600)
  }

  const shareCard = (id: string) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, status: "shared" } : c)))
    notify.success("Card shared with your company.")
  }

  const dismissCard = (id: string) => {
    setCards((prev) => prev.filter((c) => c.id !== id))
    setActiveCardId(null)
    notify.message("Card dismissed. Nothing was shared.")
  }

  const hasCard = cards.length > 0

  return (
    <div
      ref={frameRef}
      style={height ? { height } : undefined}
      className="-m-4 flex h-[calc(100dvh-4rem)] flex-col sm:-m-6 lg:-m-8"
    >
      <div className="px-4 md:px-6">
        <ImpersonationBanner />
      </div>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold tracking-tight">My Kulsan</h1>
          <span className="hidden text-sm text-muted-foreground sm:inline">Your assistant. Nothing leaves this chat without your consent.</span>
        </div>
        <div className="flex items-center gap-2">
          {/* Every answer follows the active company rules: show which version. */}
          <span className="inline-flex items-center gap-2 rounded-md border border-border px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-green-500" aria-hidden />
            Harness v{ACTIVE_RULE.version} · {ACTIVE_RULE.label.toLowerCase()} {ACTIVE_RULE.value} %
          </span>
          <Button
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setCardOpen((o) => !o)}
            aria-expanded={cardOpen}
            aria-controls="knowledge-card"
          >
            <PanelRight className="h-4 w-4" />
            Cards
            {hasCard && <span className="font-mono text-[11px] text-primary">{cards.length}</span>}
          </Button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <section className="relative flex min-w-0 flex-1 flex-col" {...dragHandlers}>
          {dragging && (
            <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-background/90 text-sm animate-in fade-in duration-150">
              <Upload className="h-6 w-6 text-primary" />
              <p className="font-medium">Drop files to attach them</p>
              <p className="text-muted-foreground">Images, PDF, Word, Excel or text. Up to 10 files of 10 MB.</p>
            </div>
          )}

          <div ref={scrollRef} className="flex-1 overflow-y-auto" aria-live="polite">
            <div className="mx-auto w-full max-w-2xl space-y-8 px-4 py-8 md:px-6">
              {messages.length === 0 && !pending ? (
                <div className="pt-[6vh]">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary">Start here</p>
                  <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight">What do you know that your team should not lose?</h2>
                  <p className="mt-3 max-w-lg text-muted-foreground">
                    Tell My Kulsan about a tool you built or a method you use, or drop a file. It asks the right questions and drafts a card you can share.
                  </p>
                  <div className="mt-8 grid gap-2 sm:grid-cols-3">
                    {STARTERS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => send(s.prompt, [], null)}
                        className="group cursor-pointer rounded-lg border border-border p-3 text-left text-sm transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <span className="font-medium">{s.label}</span>
                        <ArrowUp className="mt-3 h-4 w-4 rotate-45 text-muted-foreground transition-colors group-hover:text-primary" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) =>
                  m.role === "user" ? (
                    <UserMessage key={m.id} message={m} />
                  ) : (
                    <AssistantMessage key={m.id} message={m} streaming={m.id === streamingId} highlighted={highlighted} onCite={cite} />
                  ),
                )
              )}
              {pending && (
                <div className="flex items-center gap-1.5">
                  {[0, 150, 300].map((d) => (
                    <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" style={{ animationDelay: `${d}ms` }} />
                  ))}
                  <span className="ml-2 text-sm text-muted-foreground">Looking through the company memory</span>
                </div>
              )}
            </div>
          </div>

          <div className="px-4 pb-4 md:px-6">
            <Composer
              value={input}
              onChange={setInput}
              onSend={() => send(input)}
              onStop={stop}
              pending={pending}
              streaming={streamingId !== null}
              attachments={attachments}
              onAddFiles={addFiles}
              onRemoveAttachment={removeAttachment}
              skill={skill}
              onSkill={setSkill}
            />
          </div>
        </section>

        <aside
          id="knowledge-card"
          className={cn(
            "w-[360px] shrink-0 border-l border-border bg-background",
            "max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:w-[min(360px,92vw)] max-lg:shadow-xl max-lg:transition-transform max-lg:duration-300",
            cardOpen ? "max-lg:translate-x-0" : "max-lg:translate-x-full",
          )}
        >
          <CardPanel cards={cards} activeId={activeCardId} onSelect={setActiveCardId} onShare={shareCard} onDismiss={dismissCard} />
        </aside>
      </div>
    </div>
  )
}
