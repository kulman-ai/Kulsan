"use client"

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { ArrowDown, Menu, PanelRight, Upload } from "lucide-react"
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
import { askKulsan, conversationsApi, knowledgeApi, replyFromStored } from "@/components/assistant/api"
import { ConversationList } from "@/components/assistant/conversation-list"
import type { ChatContextInfo, ConversationDetail, ConversationSummary, ProjectSummary } from "@/lib/kulsan/types"
import type { Attachment, CardField, DraftCard, FeedItem, Message, Skill, Source } from "@/components/assistant/types"

const MAX_FILES = 10
const MAX_FILE_SIZE = 10 * 1024 * 1024
const PANEL_KEY = "kulsan:cards-panel"

const SUGGESTIONS: { skill: Skill["id"]; prompt: string }[] = [
  { skill: "check-quote", prompt: "Check this quote: 1000 € excl. tax, 670 € direct cost" },
  { skill: "document-tool", prompt: "I built a quote tool in Notion that cuts quote preparation time." },
  { skill: "share-method", prompt: "To price a job, I list every direct cost line by line, then add the margin." },
  { skill: "ask-memory", prompt: "What is the minimum gross margin on our quotes?" },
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

/** Rebuilds the messages, cards and feed of a saved conversation from what the agent returned. */
function restore(detail: ConversationDetail) {
  const messages: Message[] = []
  const cards: DraftCard[] = []
  const feed: FeedItem[] = []
  const known = new Set<string>()
  for (const m of detail.messages) {
    if (m.role === "user") {
      messages.push({ id: m.id, role: "user", text: m.content, shown: m.content.length })
      continue
    }
    const stored = m.cards && { ...m.cards, panel: m.cards.panel.filter((p) => p.type !== "proposal" || detail.proposalStatus[p.knowledgeId]) }
    const reply: Reply = stored ? replyFromStored(m.content, stored) : { text: m.content }
    const feedIds: string[] = []
    for (const draft of reply.feed ?? []) {
      if (known.has(draft.key)) continue
      known.add(draft.key)
      const id = crypto.randomUUID()
      feed.push({ ...draft, id, createdAt: 0 })
      feedIds.push(id)
    }
    let cardId: string | undefined
    if (reply.newCard && reply.newCardId) {
      cardId = reply.newCardId
      cards.push({ ...reply.newCard, id: cardId, status: detail.proposalStatus[cardId] === "validated" ? "shared" : "proposed" })
    }
    messages.push({ id: m.id, role: "assistant", text: m.content, shown: m.content.length, sources: reply.sources, diagnostic: reply.diagnostic, agents: stored?.agents, cardId, feedIds })
  }
  return { messages, cards, feed }
}

const sameSource = (a: Source, b: Source) => a.id === b.id && a.title === b.title && a.kind === b.kind

export default function AssistantChat() {
  usePageTitle("My Kulsan")
  const { ref: frameRef, height } = useFitHeight()
  const { user } = useUser()
  const firstName = user?.firstName?.trim() || null
  const greeting = useSyncExternalStore(noopSubscribe, greetingNow, () => null)
  const panelOpen = useSyncExternalStore(subscribePanel, readPanel, () => true)
  const isDesktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia("(min-width: 1024px)").matches, () => false)

  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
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
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [me, setMe] = useState<ChatContextInfo | null>(null)
  const [search, setSearch] = useState("")
  const [listLoading, setListLoading] = useState(true)
  const [listOpen, setListOpen] = useState(false)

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

  const refreshList = async (q = search) => {
    const { data } = await conversationsApi.list(q.trim() || undefined)
    if (data) {
      setConversations(data.conversations)
      setProjects(data.projects)
      setMe(data.me)
    }
    setListLoading(false)
  }

  useEffect(() => {
    const timer = setTimeout(() => void refreshList(search), search ? 250 : 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const busy = pending || streamingId !== null

  const resetChat = () => {
    flushDelete()
    if (undoTimer.current) clearTimeout(undoTimer.current)
    setMessages([])
    setCards([])
    setFeed([])
    setIgnored(null)
    setActiveCardId(null)
    setInput("")
    setAttachments([])
    setSkill(null)
  }

  const newConversation = () => {
    if (busy) return notify.error("Wait for the answer to finish.")
    resetChat()
    setConversationId(null)
    setListOpen(false)
  }

  const openConversation = async (id: string) => {
    if (busy) return notify.error("Wait for the answer to finish.")
    if (id === conversationId) return setListOpen(false)
    const { data, error } = await conversationsApi.get(id)
    if (!data) return notify.error(error ?? "This conversation could not be opened.")
    resetChat()
    const restored = restore(data)
    setMessages(restored.messages)
    setCards(restored.cards)
    setFeed(restored.feed)
    setConversationId(id)
    setListOpen(false)
    stickRef.current = true
  }

  const patchConversation = async (id: string, patch: { title?: string; projectId?: string | null }) => {
    const error = await conversationsApi.update(id, patch)
    if (error) notify.error(error)
    void refreshList()
  }

  const deleteConversation = async (id: string) => {
    const error = await conversationsApi.remove(id)
    if (error) return notify.error(error)
    if (id === conversationId) {
      resetChat()
      setConversationId(null)
    }
    void refreshList()
  }

  const createProject = async (name: string) => {
    const { error } = await conversationsApi.createProject(name)
    if (error) notify.error(error)
    void refreshList()
  }

  const renameProject = async (id: string, name: string) => {
    const error = await conversationsApi.renameProject(id, name)
    if (error) notify.error(error)
    void refreshList()
  }

  const deleteProject = async (id: string) => {
    const error = await conversationsApi.removeProject(id)
    if (error) return notify.error(error)
    void refreshList()
  }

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

  const applyReply = (reply: Reply, drafting?: DraftCard, agents?: string[]) => {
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
    setMessages((prev) => [...prev, { id, role: "assistant", text: reply.text, shown: 0, sources: reply.sources, diagnostic: reply.diagnostic, followUp: reply.followUp, agents, cardId, feedIds: added.map((f) => f.id) }])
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

    if (!demo) {
      const result = await askKulsan({
        message: text,
        history: history.filter((m) => !m.error && m.text).map((m) => ({ role: m.role, text: m.text })),
        attachments: files.map((f) => f.name),
        skill: withSkill?.id,
        conversationId: conversationId ?? undefined,
      })
      if (result.kind === "ok") {
        if (result.conversationId) setConversationId(result.conversationId)
        void refreshList()
        return applyReply(result.reply, undefined, result.agents)
      }
      if (result.kind === "error") return showError(result.message)
      setDemo(true)
    }

    replyTimer.current = setTimeout(() => {
      applyReply(think({ prompt: text, skill: withSkill?.id, attachments: files, drafting }), drafting)
    }, 700)
  }

  const send = (raw: string, files: Attachment[] = attachments, withSkill: Skill | null = skill) => {
    const text = raw.trim()
    if ((!text && files.length === 0) || pending || streamingId) return

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text, shown: text.length, attachments: files, skill: withSkill?.id },
    ])
    setInput("")
    setAttachments([])
    setSkill(null)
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
      autoFocus={docked}
      focusToken={focusToken}
      placeholder={docked ? "Reply to My Kulsan" : undefined}
    />
  )

  const list = (
    <ConversationList
      conversations={conversations}
      projects={projects}
      activeId={conversationId}
      search={search}
      onSearch={setSearch}
      loading={listLoading}
      onNew={newConversation}
      onOpen={(id) => void openConversation(id)}
      onRename={(id, title) => void patchConversation(id, { title })}
      onDelete={(id) => void deleteConversation(id)}
      onMove={(id, projectId) => void patchConversation(id, { projectId })}
      onCreateProject={(name) => void createProject(name)}
      onRenameProject={(id, name) => void renameProject(id, name)}
      onDeleteProject={(id) => void deleteProject(id)}
    />
  )

  const panel = (onClose?: () => void) => (
    <CardPanel
      cards={cards}
      feed={feed}
      messages={messages}
      me={me}
      projectName={projects.find((p) => p.id === conversations.find((c) => c.id === conversationId)?.projectId)?.name ?? null}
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
      <div className="relative flex min-h-0 flex-1">
        <aside aria-label="Conversations" className="hidden w-[260px] shrink-0 border-r border-border bg-background lg:flex lg:flex-col">
          {list}
        </aside>
        <section className="relative flex min-w-0 flex-1 flex-col bg-muted/20" {...dragHandlers}>
          <Button
            variant="ghost"
            size="icon"
            className={cn("absolute right-3 top-3 z-10 h-8 w-8 text-muted-foreground hover:text-foreground", panelShown && "bg-muted text-foreground")}
            onClick={togglePanel}
            aria-expanded={panelShown}
            aria-controls="knowledge-cards"
            aria-label={`${panelShown ? "Hide" : "Show"} the conversation panel${toReview ? `, ${toReview} to review` : ""}`}
            title="Conversation panel"
          >
            <PanelRight className="h-4 w-4" />
            {toReview > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-semibold text-primary-foreground" aria-hidden>
                {badgePulse && <span className="absolute inset-0 animate-ping rounded-full bg-primary/60 motion-reduce:hidden" />}
                <span className="relative">{toReview}</span>
              </span>
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="absolute left-3 top-3 z-10 h-8 w-8 text-muted-foreground hover:text-foreground lg:hidden"
            onClick={() => setListOpen(true)}
            aria-label="Show conversations"
          >
            <Menu className="h-4 w-4" />
          </Button>
          {demo && (
            <span
              className="absolute left-14 top-3 lg:left-3 z-10 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground shadow-xs"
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
                      {greeting ? `${greeting}${firstName ? `, ${firstName}` : ""}` : " "}
                    </h2>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground sm:text-base">
                    What do you know that your team should not lose?
                  </p>
                </div>
                {composer(false)}
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => {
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
                          onCite={(id) => cite(id, m)}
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

        {panelOpen && (
          <aside id="knowledge-cards" aria-label="Conversation panel" className="hidden w-[320px] shrink-0 border-l border-border bg-background lg:flex lg:flex-col xl:w-[360px]">
            {panel()}
          </aside>
        )}
      </div>

      <Sheet open={listOpen && !isDesktop} onOpenChange={setListOpen}>
        <SheetContent side="left" className="flex w-[min(300px,100vw)] flex-col gap-0 p-0 sm:max-w-[300px]">
          <SheetTitle className="sr-only">Conversations</SheetTitle>
          <SheetDescription className="sr-only">Your saved conversations and projects.</SheetDescription>
          {list}
        </SheetContent>
      </Sheet>

      <Sheet open={sheetOpen && !isDesktop} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="flex w-[min(380px,100vw)] flex-col gap-0 p-0 sm:max-w-[380px] [&>button:last-child]:hidden">
          <SheetTitle className="sr-only">Conversation panel</SheetTitle>
          <SheetDescription className="sr-only">Context, agents, sources, rules, memory proposals and actions of this conversation. Nothing is shared until you validate it.</SheetDescription>
          <div id={isDesktop ? undefined : "knowledge-cards"} className="flex min-h-0 flex-1 flex-col">
            {panel(() => setSheetOpen(false))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
