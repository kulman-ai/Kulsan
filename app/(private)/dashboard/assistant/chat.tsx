"use client"

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { ArrowDown, Compass, PanelRight, Sparkles, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { usePageTitle } from "@/hooks/use-page-title"
import { useUser } from "@/lib/contexts/user-context"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { ImpersonationBanner } from "@/components/admin/impersonation-banner"
import { CardPanel } from "@/components/assistant/card-panel"
import { Composer } from "@/components/assistant/composer"
import { AssistantMessage, BrandMark, UserMessage } from "@/components/assistant/message"
import { SKILLS, think, type Reply } from "@/components/assistant/mock-brain"
import { askKulsan, knowledgeApi } from "@/components/assistant/api"
import type { Attachment, CardField, DraftCard, FeedItem, Message, Skill, Source } from "@/components/assistant/types"
import type { AskMode } from "@/lib/kulsan/types"

const MAX_FILES = 10
const MAX_FILE_SIZE = 10 * 1024 * 1024
const PANEL_KEY = "kulsan:cards-panel"

const SUGGESTIONS: { skill: Skill["id"]; prompt: string }[] = [
  { skill: "check-quote", prompt: "Check this quote: 1000 € excl. tax, 670 € direct cost" },
  { skill: "document-tool", prompt: "I built a quote tool in Notion that cuts quote preparation time." },
  { skill: "share-method", prompt: "To price a job, I list every direct cost line by line, then add the margin." },
  { skill: "ask-memory", prompt: "What is the minimum gross margin on our quotes?" },
]
const LEADER_SUGGESTIONS = [
  "Can we grow our activity by 30 % without hiring?",
  "Which know-how depends on a single person?",
  "Are our quotes above the minimum margin?",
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

// Panel open state lives in localStorage; useSyncExternalStore avoids a hydration mismatch.
const panelListeners = new Set<() => void>()
function subscribePanel(cb: () => void) {
  panelListeners.add(cb)
  window.addEventListener("storage", cb)
  return () => {
    panelListeners.delete(cb)
    window.removeEventListener("storage", cb)
  }
}
function readPanel() {
  try {
    return localStorage.getItem(PANEL_KEY) !== "closed"
  } catch {
    return true
  }
}
function writePanel(open: boolean) {
  try {
    localStorage.setItem(PANEL_KEY, open ? "open" : "closed")
  } catch {}
  panelListeners.forEach((l) => l())
}

function subscribeDesktop(cb: () => void) {
  const mq = window.matchMedia("(min-width: 1024px)")
  mq.addEventListener("change", cb)
  return () => mq.removeEventListener("change", cb)
}

const noopSubscribe = () => () => {}
function greetingNow() {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"
}

// Module-level so the React compiler does not treat reply handlers as render code.
const now = () => Date.now()

const sameSource = (a: Source, b: Source) => a.id === b.id && a.title === b.title && a.kind === b.kind

export default function AssistantChat({ canUseLeader, requestedLeader }: {
  canUseLeader: boolean
  requestedLeader: boolean
}) {
  usePageTitle("My Kulsan")
  const { ref: frameRef, height } = useFitHeight()
  const { user } = useUser()
  const firstName = user?.firstName?.trim() || null
  const greeting = useSyncExternalStore(noopSubscribe, greetingNow, () => null)
  const panelOpen = useSyncExternalStore(subscribePanel, readPanel, () => true)
  const isDesktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia("(min-width: 1024px)").matches, () => false)

  const [mode, setMode] = useState<AskMode>(canUseLeader && requestedLeader ? "leader" : "employee")
  const [threads, setThreads] = useState<Record<AskMode, Message[]>>({ employee: [], leader: [] })
  const [drafts, setDrafts] = useState<Record<AskMode, string>>({ employee: "", leader: "" })
  const leader = mode === "leader" && canUseLeader
  const activeMode = leader ? "leader" : "employee"
  const messages = threads[activeMode]
  const input = drafts[activeMode]
  const setMessages = (update: (previous: Message[]) => Message[]) =>
    setThreads((previous) => ({ ...previous, [activeMode]: update(previous[activeMode]) }))
  const setInput = (value: string) => setDrafts((previous) => ({ ...previous, [activeMode]: value }))
  const [streamingId, setStreamingId] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [skill, setSkill] = useState<Skill | null>(null)
  const [cards, setCards] = useState<DraftCard[]>([])
  const [feed, setFeed] = useState<FeedItem[]>([])
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [flashCardId, setFlashCardId] = useState<string | null>(null)
  const [leavingId, setLeavingId] = useState<string | null>(null)
  const [sharedId, setSharedId] = useState<string | null>(null)
  const [ignored, setIgnored] = useState<{ card: DraftCard; index: number } | null>(null)
  const [badgePulse, setBadgePulse] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [highlighted, setHighlighted] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [atBottom, setAtBottom] = useState(true)
  const [focusToken, setFocusToken] = useState(0)
  const [demo, setDemo] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const objectUrls = useRef<string[]>([])
  const dragDepth = useRef(0)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Ignore is undoable for 5 s, so the DELETE of a stored card waits until the window closes.
  const pendingDelete = useRef<string | null>(null)
  const validating = useRef(new Set<string>())

  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [messages, pending])

  useEffect(() => {
    const urls = objectUrls.current
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (replyTimer.current) clearTimeout(replyTimer.current)
      if (undoTimer.current) clearTimeout(undoTimer.current)
      if (pendingDelete.current) void knowledgeApi.remove(pendingDelete.current, true)
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48
    stickRef.current = bottom
    setAtBottom(bottom)
  }

  const scrollToBottom = () => {
    const el = scrollRef.current
    if (!el) return
    stickRef.current = true
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" })
  }

  const switchMode = (next: AskMode) => {
    if (pending || streamingId || next === activeMode || (next === "leader" && !canUseLeader)) return
    stickRef.current = true
    setAtBottom(true)
    setSheetOpen(false)
    setDragging(false)
    dragDepth.current = 0
    setMode(next)
  }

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

  // ─── Cards panel ───────────────────────────────────────────────────────────

  const togglePanel = () => {
    if (isDesktop) writePanel(!panelOpen)
    else setSheetOpen((o) => !o)
  }

  const highlightCard = (id: string) => {
    setActiveCardId(id)
    setFlashCardId(id)
    setTimeout(() => setFlashCardId((f) => (f === id ? null : f)), 1600)
  }

  const revealCard = (id: string) => {
    highlightCard(id)
    if (isDesktop) {
      if (!panelOpen) writePanel(true)
    } else {
      setSheetOpen(true)
    }
  }

  // A new proposal opens the panel on desktop; on mobile the Sheet would cover the chat, so the badge pulses instead.
  const announceCard = (id: string, pulse = true) => {
    highlightCard(id)
    if (isDesktop) {
      if (!panelOpen) writePanel(true)
    } else if (pulse) {
      setBadgePulse(true)
      setTimeout(() => setBadgePulse(false), 3000)
    }
  }

  const validateCard = async (id: string) => {
    if (cards.find((c) => c.id === id)?.remote) {
      if (validating.current.has(id)) return
      validating.current.add(id)
      const error = await knowledgeApi.validate(id)
      validating.current.delete(id)
      if (error) return notify.error(error)
    }
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, status: "shared" } : c)))
    setSharedId(id)
    setTimeout(() => setSharedId((s) => (s === id ? null : s)), 2000)
  }

  const flushDelete = () => {
    const id = pendingDelete.current
    pendingDelete.current = null
    if (id) void knowledgeApi.remove(id)
  }

  const ignoreCard = (id: string) => {
    const index = cards.findIndex((c) => c.id === id)
    if (index < 0) return
    const card = cards[index]
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    setLeavingId(id)
    setTimeout(() => {
      setCards((prev) => prev.filter((c) => c.id !== id))
      setLeavingId((l) => (l === id ? null : l))
      setActiveCardId((a) => (a === id ? null : a))
    }, reduce ? 0 : 200)
    setIgnored({ card, index })
    if (undoTimer.current) clearTimeout(undoTimer.current)
    flushDelete()
    if (card.remote) pendingDelete.current = card.id
    undoTimer.current = setTimeout(() => {
      setIgnored(null)
      flushDelete()
    }, 5000)
  }

  const undoIgnore = () => {
    if (!ignored) return
    if (undoTimer.current) clearTimeout(undoTimer.current)
    pendingDelete.current = null
    const { card, index } = ignored
    setCards((prev) => (prev.some((c) => c.id === card.id) ? prev : [...prev.slice(0, index), card, ...prev.slice(index)]))
    setIgnored(null)
    highlightCard(card.id)
  }

  const editCard = async (id: string, patch: { title: string; fields: CardField[] }) => {
    if (cards.find((c) => c.id === id)?.remote) {
      const error = await knowledgeApi.edit(id, { title: patch.title, content: patch.fields.map((f) => f.value).join("\n\n") })
      if (error) return notify.error(error)
    }
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  const updateFeed = (id: string, patch: { flagged?: boolean; backup?: string }) => {
    setFeed((prev) => prev.map((f) => (f.id === id ? ({ ...f, ...patch } as FeedItem) : f)))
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

  const applyReply = (reply: Reply, drafting?: DraftCard) => {
    const id = crypto.randomUUID()
    let cardId: string | undefined

    const known = new Set(feed.map((f) => f.key))
    const added: FeedItem[] = []
    for (const draft of reply.feed ?? []) {
      if (known.has(draft.key)) continue
      known.add(draft.key)
      added.push({ ...draft, id: crypto.randomUUID(), createdAt: now() })
    }
    if (added.length > 0) setFeed((prev) => [...prev, ...added])

    if (reply.completeCard && drafting) {
      cardId = drafting.id
      setCards((prev) => prev.map((c) => (c.id === drafting.id ? reply.completeCard!(c) : c)))
    } else if (reply.newCard) {
      cardId = reply.newCardId ?? crypto.randomUUID()
      const card = { ...reply.newCard, id: cardId, createdAt: now() }
      setCards((prev) => [...prev, card])
      announceCard(cardId)
    } else if (added.length > 0) {
      announceCard(added[0].id, false)
    }

    setPending(false)
    setMessages((prev) => [...prev, { id, role: "assistant", text: reply.text, shown: 0, sources: reply.sources, leaderDetails: reply.leaderDetails, followUp: reply.followUp, cardId, feedIds: added.map((f) => f.id) }])
    stream(id, reply.text.length)
  }

  const showError = (text: string) => {
    const id = crypto.randomUUID()
    setPending(false)
    setMessages((prev) => [...prev, { id, role: "assistant", text, shown: text.length, error: true }])
  }

  const respond = async (text: string, files: Attachment[], withSkill: Skill | null, history: Message[]) => {
    const drafting = cards.findLast((c) => c.status === "proposed")
    setPending(true)
    stickRef.current = true

    if (!demo || leader) {
      const result = await askKulsan({
        message: text,
        history: history.filter((m) => !m.error && m.text).map((m) => ({ role: m.role, text: m.text })),
        attachments: files.map((f) => f.name),
        skill: withSkill?.id,
        mode: activeMode,
      })
      if (result.kind === "ok") return applyReply(result.reply)
      if (result.kind === "error") return showError(result.message)
      setDemo(true)
    }

    replyTimer.current = setTimeout(() => {
      applyReply(think({ prompt: text, skill: withSkill?.id, attachments: files, drafting }), drafting)
    }, 700)
  }

  const send = (raw: string, files: Attachment[] = attachments, withSkill: Skill | null = skill) => {
    const text = raw.trim()
    if (leader && !text) return
    if ((!text && files.length === 0) || pending || streamingId) return

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text, shown: text.length, attachments: files, skill: withSkill?.id },
    ])
    setInput("")
    if (!leader) {
      setAttachments([])
      setSkill(null)
    }
    void respond(text, files, withSkill, messages)
  }

  // Only answers that touched no card can be replayed without duplicating or corrupting cards.
  const retry = (assistantId: string) => {
    if (pending || streamingId) return
    const index = messages.findIndex((m) => m.id === assistantId)
    const promptIndex = messages.slice(0, index).findLastIndex((m) => m.role === "user")
    const prompt = messages[promptIndex]
    if (!prompt) return
    setMessages((prev) => prev.filter((m) => m.id !== assistantId))
    void respond(prompt.text, prompt.attachments ?? [], SKILLS.find((s) => s.id === prompt.skill) ?? null, messages.slice(0, promptIndex))
  }

  const cite = (id: number, message: Message) => {
    setHighlighted(id)
    setTimeout(() => setHighlighted((h) => (h === id ? null : h)), 1600)
    const source = message.sources?.find((s) => s.id === id)
    if (!source) return
    const item = feed.findLast((f) => (source.kind === "rule" ? f.type === "rule" : source.kind === "odoo" ? f.type === "odoo" && source.title.startsWith(`Odoo · ${f.label}`) : f.type === "known" && f.card.title === source.title))
    const card = cards.findLast((c) => c.sources.some((s) => sameSource(s, source)))
    const target = item?.id ?? card?.id
    if (target) revealCard(target)
  }

  const pickSuggestion = (s: (typeof SUGGESTIONS)[number]) => {
    setSkill(SKILLS.find((k) => k.id === s.skill) ?? null)
    setInput(s.prompt)
    setFocusToken((t) => t + 1)
  }

  const empty = messages.length === 0 && !pending
  const toReview = cards.filter((c) => c.status === "proposed").length
  const lastAssistantId = messages.findLast((m) => m.role === "assistant")?.id
  const panelShown = isDesktop ? panelOpen : sheetOpen

  const composer = (docked: boolean) => (
    <Composer
      key={activeMode}
      value={input}
      onChange={setInput}
      onSend={() => leader ? send(input, [], null) : send(input)}
      onStop={stop}
      pending={pending}
      streaming={streamingId !== null}
      attachments={leader ? [] : attachments}
      onAddFiles={addFiles}
      onRemoveAttachment={removeAttachment}
      skill={leader ? null : skill}
      onSkill={setSkill}
      autoFocus={docked}
      focusToken={focusToken}
      placeholder={leader ? "Ask about growth, margins, capacity or know-how risks" : docked ? "Reply to My Kulsan" : undefined}
      textOnly={leader}
    />
  )

  const panel = (onClose?: () => void) => (
    <CardPanel
      cards={cards}
      feed={feed}
      onUpdateFeed={updateFeed}
      activeId={activeCardId}
      flashId={flashCardId}
      leavingId={leavingId}
      sharedId={sharedId}
      undoTitle={ignored?.card.title ?? null}
      onValidate={validateCard}
      onIgnore={ignoreCard}
      onEdit={editCard}
      onUndo={undoIgnore}
      onClose={onClose}
    />
  )

  return (
    <div
      ref={frameRef}
      style={height ? { height } : undefined}
      className="-m-4 flex h-[calc(100dvh-4rem)] flex-col sm:-m-6 lg:-m-8"
    >
      <div className="px-4 md:px-6">
        <ImpersonationBanner />
      </div>
      <h1 className="sr-only">My Kulsan</h1>
      {canUseLeader && (
        <div className="flex flex-wrap gap-1 border-b border-border bg-background px-4 py-2" role="group" aria-label="Choose an agent">
          <Button type="button" size="sm" variant={!leader ? "secondary" : "ghost"} aria-pressed={!leader} disabled={pending || streamingId !== null} onClick={() => switchMode("employee")}>
            <Sparkles aria-hidden="true" />
            My Kulsan
          </Button>
          <Button type="button" size="sm" variant={leader ? "secondary" : "ghost"} aria-pressed={leader} disabled={pending || streamingId !== null} onClick={() => switchMode("leader")}>
            <Compass aria-hidden="true" />
            Leader assistant
          </Button>
        </div>
      )}
      {requestedLeader && !canUseLeader && (
        <p role="status" className="border-b border-border bg-background px-4 py-2 text-sm text-muted-foreground">
          The Leader assistant is reserved to authorized company rule approvers.
        </p>
      )}

      <div className="relative flex min-h-0 flex-1">
        <section className="relative flex min-w-0 flex-1 flex-col bg-muted/20" {...(!leader ? dragHandlers : {})}>
          {!leader && <Button
            variant="ghost"
            size="icon"
            className={cn("absolute right-3 top-3 z-10 h-8 w-8 text-muted-foreground hover:text-foreground", panelShown && "bg-muted text-foreground")}
            onClick={togglePanel}
            aria-expanded={panelShown}
            aria-controls="knowledge-cards"
            aria-label={`${panelShown ? "Hide" : "Show"} knowledge cards${toReview ? `, ${toReview} to review` : ""}`}
            title="Knowledge cards"
          >
            <PanelRight className="h-4 w-4" />
            {toReview > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-semibold text-primary-foreground" aria-hidden>
                {badgePulse && <span className="absolute inset-0 animate-ping rounded-full bg-primary/60 motion-reduce:hidden" />}
                <span className="relative">{toReview}</span>
              </span>
            )}
          </Button>}
          {demo && !leader && (
            <span
              className="absolute left-3 top-3 z-10 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground shadow-xs"
              title="The AI is not connected on this environment: answers come from a local demo."
            >
              Demo mode
            </span>
          )}
          {dragging && (
            <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary bg-background/90 text-sm animate-in fade-in duration-150 motion-reduce:animate-none">
              <Upload className="h-6 w-6 text-primary" />
              <p className="font-medium">Drop files to attach them</p>
              <p className="text-muted-foreground">Images, PDF, Word, Excel or text. Up to 10 files of 10 MB.</p>
            </div>
          )}

          {empty ? (
            <div className="flex flex-1 flex-col overflow-y-auto px-4 md:px-6">
              <div className="m-auto w-full max-w-3xl py-8">
                <div className="mb-8 text-center">
                  <div className="flex items-center justify-center gap-3">
                    <BrandMark className="h-9 w-9 rounded-xl" />
                    <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                      {leader ? "Leader assistant" : greeting ? `${greeting}${firstName ? `, ${firstName}` : ""}` : " "}
                    </h2>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground sm:text-base">
                    {leader ? "Get a diagnosis based on company knowledge, active rules and Odoo." : "What do you know that your team should not lose?"}
                  </p>
                </div>
                {composer(false)}
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {leader ? LEADER_SUGGESTIONS.map((prompt) => (
                    <Button key={prompt} type="button" variant="outline" className="h-auto whitespace-normal text-left" onClick={() => {
                      setInput(prompt)
                      setFocusToken((token) => token + 1)
                    }}>
                      {prompt}
                    </Button>
                  )) : SUGGESTIONS.map((s) => {
                    const k = SKILLS.find((x) => x.id === s.skill)!
                    return (
                      <button
                        key={s.skill}
                        type="button"
                        onClick={() => pickSuggestion(s)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground/80 shadow-xs transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <k.icon className="h-4 w-4 text-primary" />
                        {k.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="relative min-h-0 flex-1">
                <div ref={scrollRef} onScroll={onScroll} className="h-full overflow-y-auto" aria-live="polite">
                  <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8 md:px-6">
                    {messages.map((m) =>
                      m.role === "user" ? (
                        <UserMessage key={m.id} message={m} />
                      ) : (
                        <AssistantMessage
                          key={m.id}
                          message={m}
                          streaming={m.id === streamingId}
                          isLast={m.id === lastAssistantId}
                          highlighted={highlighted}
                          onCite={leader ? undefined : (id) => cite(id, m)}
                          cardTitle={cards.find((c) => c.id === m.cardId)?.title}
                          cardShared={cards.find((c) => c.id === m.cardId)?.status === "shared"}
                          feedCount={m.feedIds?.filter((f) => feed.some((x) => x.id === f)).length}
                          onOpenFeed={m.feedIds?.length ? () => revealCard(m.feedIds![0]) : undefined}
                          onOpenCard={m.cardId ? () => revealCard(m.cardId!) : undefined}
                          onRetry={m.id === lastAssistantId && !m.cardId && !pending && !streamingId ? () => retry(m.id) : undefined}
                        />
                      ),
                    )}
                    {pending && (
                      <div className="flex items-center gap-3 sm:gap-4">
                        <BrandMark />
                        <div className="flex items-center gap-1.5">
                          {[0, 150, 300].map((d) => (
                            <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />
                          ))}
                          <span className="ml-2 text-sm text-muted-foreground">Looking through the company memory</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {!atBottom && (
                  <Button
                    variant="outline"
                    size="icon"
                    className="absolute bottom-3 left-1/2 h-8 w-8 -translate-x-1/2 rounded-full bg-background shadow-md animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none"
                    onClick={scrollToBottom}
                    aria-label="Scroll to the latest message"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <div className="px-4 pb-3 pt-1 md:px-6">{composer(true)}</div>
            </>
          )}
        </section>

        {panelOpen && !leader && (
          <aside id="knowledge-cards" aria-label="Knowledge cards" className="hidden w-[320px] shrink-0 border-l border-border bg-background lg:flex lg:flex-col xl:w-[360px]">
            {panel()}
          </aside>
        )}
      </div>

      <Sheet open={sheetOpen && !isDesktop && !leader} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="flex w-[min(380px,100vw)] flex-col gap-0 p-0 sm:max-w-[380px] [&>button:last-child]:hidden">
          <SheetTitle className="sr-only">Knowledge cards</SheetTitle>
          <SheetDescription className="sr-only">Cards My Kulsan proposes from this conversation. Nothing is shared until you validate it.</SheetDescription>
          <div id={isDesktop ? undefined : "knowledge-cards"} className="flex min-h-0 flex-1 flex-col">
            {panel(() => setSheetOpen(false))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
