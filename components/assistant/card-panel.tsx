"use client"

import { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { AlertTriangle, ArrowUpRight, BookOpen, Bot, Calculator, Check, ChevronDown, CircleUser, Database, Flag, Info, LifeBuoy, ListChecks, MessageSquareText, Pencil, Scale, Sparkles, Undo2, Users, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { ACTIVE_RULE, COLLEAGUES } from "./mock-brain"
import type { ChatContextInfo, RuleSnapshot } from "@/lib/kulsan/types"
import { AGENTS } from "@/lib/kulsan/agents"
import type { CardField, CompanyCard, DraftCard, FeedItem, Message } from "./types"

const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" })
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })
const euros = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))

function useReveal(active: boolean, flash: boolean) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!active) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ref.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" })
  }, [active, flash])
  return ref
}

function RuleBody({ rule }: { rule: RuleSnapshot }) {
  return (
    <>
      <p className="mt-2.5 text-[15px] font-semibold leading-snug">
        {rule.label} {rule.value} % <span className="font-mono text-xs font-medium text-muted-foreground">· v{rule.version}</span>
      </p>
      {rule.approvedAt && (
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Approved{rule.approvedBy ? ` by ${rule.approvedBy}` : ""} on <time dateTime={rule.approvedAt}>{formatDate(rule.approvedAt)}</time>.
        </p>
      )}
      {rule.previous && (
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          Previously {rule.previous.value} % (v{rule.previous.version}).
        </p>
      )}
    </>
  )
}

function StatusPill({ card }: { card: DraftCard }) {
  const shared = card.status === "shared"
  return (
    <span
      key={card.status}
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium animate-in zoom-in-95 fade-in duration-300 motion-reduce:animate-none",
        shared ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" : "bg-primary/10 text-primary",
      )}
    >
      {shared ? <Users className="h-3 w-3 shrink-0" /> : <Sparkles className="h-3 w-3 shrink-0" />}
      <span className="truncate">{shared ? "Shared with your company" : "My Kulsan suggests sharing this"}</span>
    </span>
  )
}

const inputClass =
  "w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"

function CardEditor({ card, onSave, onCancel }: {
  card: DraftCard
  onSave: (patch: { title: string; fields: CardField[] }) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(card.title)
  const [fields, setFields] = useState(card.fields)
  const id = useId()
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        onSave({ title: title.trim() || card.title, fields: fields.filter((f) => f.value.trim()) })
      }}
    >
      <div>
        <label htmlFor={`${id}-title`} className="text-xs font-medium text-muted-foreground">Title</label>
        <input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} className={cn(inputClass, "mt-1 font-semibold")} autoFocus />
      </div>
      {fields.map((f, i) => (
        <div key={i}>
          <label htmlFor={`${id}-${i}`} className="text-xs font-medium text-muted-foreground">{f.label}</label>
          <textarea
            id={`${id}-${i}`}
            value={f.value}
            rows={Math.min(Math.max(Math.ceil(f.value.length / 40), 2), 6)}
            onChange={(e) => setFields((prev) => prev.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
            className={cn(inputClass, "mt-1 resize-y leading-6")}
          />
        </div>
      ))}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" variant="outline">Save changes</Button>
      </div>
    </form>
  )
}

function KnowledgeCard({ card, active, flash, leaving, justShared, onValidate, onIgnore, onEdit }: {
  card: DraftCard
  active: boolean
  flash: boolean
  leaving: boolean
  justShared: boolean
  onValidate: () => void
  onIgnore: () => void
  onEdit: (patch: { title: string; fields: CardField[] }) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const ref = useReveal(active, flash)
  const preview = card.fields.map((f) => f.value).join(" · ")
  const bodyId = `card-body-${card.id}`
  const proposed = card.status === "proposed"

  return (
    <article
      ref={ref}
      aria-label={card.title}
      className={cn(
        "rounded-2xl border bg-background p-4 shadow-xs transition-[border-color,box-shadow,opacity,transform] duration-200 animate-in fade-in slide-in-from-top-2 motion-reduce:animate-none motion-reduce:transition-none",
        proposed ? "border-primary/30" : "border-border",
        active && proposed && "border-primary/60 shadow-[0_4px_18px_-8px_hsl(var(--primary)/0.45)]",
        flash && "ring-2 ring-primary/40 ring-offset-2 ring-offset-background",
        justShared && "ring-2 ring-green-500/40 ring-offset-2 ring-offset-background",
        leaving && "pointer-events-none scale-95 opacity-0",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <StatusPill card={card} />
        {card.createdAt && (
          <time dateTime={new Date(card.createdAt).toISOString()} className="shrink-0 font-mono text-[11px] text-muted-foreground">
            {timeFormat.format(card.createdAt)}
          </time>
        )}
      </div>

      {editing ? (
        <CardEditor
          card={card}
          onCancel={() => setEditing(false)}
          onSave={(patch) => {
            onEdit(patch)
            setEditing(false)
          }}
        />
      ) : (
        <>
          <h3 className="mt-3 text-[15px] font-semibold leading-snug">{card.title}</h3>
          {proposed && card.reason && (
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              <span className="font-medium text-foreground/80">Why: </span>
              {card.reason}
            </p>
          )}

          {!expanded && preview && <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">{preview}</p>}

          {expanded && (
            <dl id={bodyId} className="mt-3 space-y-3 animate-in fade-in duration-200 motion-reduce:animate-none">
              {card.fields.map((f, i) => (
                <div key={i}>
                  <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-sm leading-6">{f.value}</dd>
                </div>
              ))}
              {card.sources.length > 0 && (
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">Built on</dt>
                  <dd className="mt-1 space-y-1">
                    {card.sources.map((s) => (
                      <p key={s.id} className="flex items-baseline gap-2 text-sm">
                        <span className="font-mono text-xs font-semibold text-primary">{s.id}</span>
                        <span className="min-w-0 truncate">{s.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">· {s.author}</span>
                      </p>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          )}

          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {card.sources.length === 0 ? "From your words" : `${card.sources.length} source${card.sources.length > 1 ? "s" : ""}`} · {card.fields.length} field{card.fields.length > 1 ? "s" : ""}
            </span>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-controls={bodyId}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              {expanded ? "Show less" : "Read full card"}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
            </button>
          </div>
        </>
      )}

      {card.status === "shared" ? (
        <p className="mt-3 flex items-start gap-2 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
          <Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600", justShared && "animate-in zoom-in-50 duration-300 motion-reduce:animate-none")} />
          Your colleagues can now find this card in the company memory, with your name as the author.
        </p>
      ) : (
        !editing && (
          <div className="mt-3 flex gap-2 border-t border-border pt-3">
            <Button size="sm" className="flex-1" onClick={onValidate}>
              <Check className="h-4 w-4" />
              Validate
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(true)} aria-label={`Edit the card ${card.title}`} title="Edit before validating">
              <Pencil className="h-4 w-4" />
              <span className="max-sm:sr-only">Edit</span>
            </Button>
            <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground" onClick={onIgnore} aria-label={`Ignore the card ${card.title}`} title="Ignore: nothing is shared">
              <X className="h-4 w-4" />
              <span className="max-sm:sr-only">Ignore</span>
            </Button>
          </div>
        )
      )}
    </article>
  )
}

const FEED_LOOK = {
  known: { icon: BookOpen, label: "Already known in your company", tone: "text-sky-700 dark:text-sky-300" },
  rule: { icon: Scale, label: "Active rule", tone: "text-violet-700 dark:text-violet-300" },
  quote: { icon: Calculator, label: "Quote check", tone: "text-foreground/80" },
  contradiction: { icon: AlertTriangle, label: "Contradiction", tone: "text-orange-700 dark:text-orange-300" },
  handover: { icon: LifeBuoy, label: "Handover risk", tone: "text-rose-700 dark:text-rose-300" },
  odoo: { icon: Database, label: "From your Odoo", tone: "text-emerald-700 dark:text-emerald-300" },
} as const

const ODOO_STATUS: Record<string, { label: string; tone: string }> = {
  draft: { label: "Quotation", tone: "bg-muted text-muted-foreground" },
  sent: { label: "Sent", tone: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300" },
  sale: { label: "Order", tone: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" },
  cancel: { label: "Cancelled", tone: "bg-muted text-muted-foreground line-through" },
  not_paid: { label: "Not paid", tone: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
  partial: { label: "Partly paid", tone: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300" },
  in_payment: { label: "In payment", tone: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300" },
  paid: { label: "Paid", tone: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" },
  reversed: { label: "Reversed", tone: "bg-muted text-muted-foreground" },
}

const money = (amount: number, currency: string | null) => `${euros.format(amount)}${currency ? ` ${currency}` : ""}`

function SourceLine({ card }: { card: CompanyCard }) {
  return (
    <p className="text-[11px] leading-4 text-muted-foreground">
      {card.author} · {card.team} · <time dateTime={card.date}>{formatDate(card.date)}</time>
    </p>
  )
}

function FeedCard({ item, active, flash, onUpdate }: {
  item: FeedItem
  active: boolean
  flash: boolean
  onUpdate: (patch: { flagged?: boolean; backup?: string }) => void
}) {
  const ref = useReveal(active, flash)
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState(COLLEAGUES[0])
  const look = FEED_LOOK[item.type]
  const bodyId = `feed-body-${item.id}`

  return (
    <article
      ref={ref}
      aria-label={look.label}
      className={cn(
        "rounded-2xl border border-border bg-background p-4 shadow-xs transition-[border-color,box-shadow] duration-200 animate-in fade-in slide-in-from-top-2 motion-reduce:animate-none motion-reduce:transition-none",
        flash && "ring-2 ring-primary/40 ring-offset-2 ring-offset-background",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide", look.tone)}>
          <look.icon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{item.type === "odoo" ? `${look.label} · ${item.label}` : look.label}</span>
        </span>
        <time dateTime={new Date(item.createdAt).toISOString()} className="shrink-0 font-mono text-[11px] text-muted-foreground">
          {timeFormat.format(item.createdAt)}
        </time>
      </div>

      {item.type === "known" && (
        <>
          <h3 className="mt-2.5 text-[15px] font-semibold leading-snug">{item.card.title}</h3>
          <div className="mt-1 flex items-center justify-between gap-2">
            <SourceLine card={item.card} />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={bodyId}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              {open ? "Close" : "Open"}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
            </button>
          </div>
          {open && <p id={bodyId} className="mt-2 text-sm leading-6 animate-in fade-in duration-200 motion-reduce:animate-none">{item.card.summary}</p>}
        </>
      )}

      {item.type === "rule" && <RuleBody rule={item.rule ?? ACTIVE_RULE} />}

      {item.type === "quote" && (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            {[
              ["Amount excl. tax", `${euros.format(item.amount)} €`],
              ["Direct cost", `${euros.format(item.cost)} €`],
              ["Gross margin", `${item.margin} %`],
              ["Threshold", `${item.threshold} %`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-mono font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p
            className={cn(
              "mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium",
              item.admissible ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
            )}
          >
            {item.admissible ? <Check className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
            {item.admissible ? "Admissible" : "Needs exceptional approval"}
          </p>
        </>
      )}

      {item.type === "contradiction" && (
        <>
          <h3 className="mt-2.5 text-[15px] font-semibold leading-snug">{item.topic}</h3>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {item.sides.map((side) => (
              <div key={side.id} className="flex flex-col gap-1 rounded-xl border border-border bg-muted/40 p-2.5">
                <p className="text-[11px] font-semibold text-foreground/80">{side.team}</p>
                <p className="text-sm font-medium leading-snug">{side.title}</p>
                <p className="text-xs leading-5 text-muted-foreground">{side.summary}</p>
                <p className="mt-auto pt-1 text-[11px] leading-4 text-muted-foreground">
                  {side.author} · <time dateTime={side.date}>{formatDate(side.date)}</time>
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">My Kulsan does not choose: ask the owners to agree.</p>
          <div className="mt-3 border-t border-border pt-3">
            {item.flagged ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700 dark:text-orange-300">
                <Flag className="h-3.5 w-3.5" />
                Flagged
              </p>
            ) : (
              <Button size="sm" variant="outline" className="w-full" onClick={() => onUpdate({ flagged: true })}>
                <Flag className="h-4 w-4" />
                Flag to owners
              </Button>
            )}
          </div>
        </>
      )}

      {item.type === "odoo" && (
        <>
          <p className="mt-2.5 text-xs leading-5 text-muted-foreground">
            {item.count === 0 ? "Nothing matches in Odoo." : `${item.count} result${item.count > 1 ? "s" : ""}${item.count > item.rows.length ? `, first ${item.rows.length} shown` : ""} · read only`}
          </p>
          {item.rows.length > 0 && (
            <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
              {item.rows.map((row, i) => {
                const status = row.status ? ODOO_STATUS[row.status] : undefined
                return (
                  <li key={`${row.name}-${i}`} className="flex items-center gap-2 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium leading-5">{row.name}</p>
                      {row.detail && <p className="truncate text-[11px] leading-4 text-muted-foreground">{row.detail}</p>}
                    </div>
                    {row.amount !== null && <span className="shrink-0 font-mono text-sm tabular-nums">{euros.format(row.amount)}</span>}
                    {row.status && (
                      <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium", status?.tone ?? "bg-muted text-muted-foreground")}>
                        {status?.label ?? row.status}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {item.totals.map((t) => (
            <p key={`${t.label}-${t.currency}`} className="mt-2 flex items-baseline justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
              <span className="text-xs font-medium text-muted-foreground">
                {t.label}
                {!item.totalsComplete && " (first 1000)"}
              </span>
              <span className="font-mono font-semibold tabular-nums">{money(t.amount, t.currency)}</span>
            </p>
          ))}
          <div className="mt-3 border-t border-border pt-3">
            <Link
              href="/dashboard/connectors/odoo"
              className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-foreground/80 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              View in KULSAN
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </>
      )}

      {item.type === "handover" && (
        <>
          <h3 className="mt-2.5 text-[15px] font-semibold leading-snug">Only you know this tool. Who can take over?</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.tool}</p>
          <div className="mt-3 border-t border-border pt-3">
            {item.backup ? (
              <p className="inline-flex items-center gap-1.5 text-sm font-medium">
                <Check className="h-4 w-4 text-green-600" />
                Backup: {item.backup}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <label htmlFor={`backup-${item.id}`} className="sr-only">Backup colleague</label>
                <select
                  id={`backup-${item.id}`}
                  value={pick}
                  onChange={(e) => setPick(e.target.value)}
                  className="h-8 w-full cursor-pointer rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                >
                  {COLLEAGUES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <Button size="sm" variant="outline" onClick={() => onUpdate({ backup: pick })}>Name a backup</Button>
              </div>
            )}
          </div>
        </>
      )}
    </article>
  )
}

const TABS = [
  { id: "context", label: "Context", icon: CircleUser },
  { id: "agents", label: "Agents", icon: Bot },
  { id: "sources", label: "Sources", icon: BookOpen },
  { id: "rules", label: "Rules", icon: Scale },
  { id: "memory", label: "Memory", icon: Sparkles },
  { id: "actions", label: "Actions", icon: ListChecks },
] as const
type TabId = (typeof TABS)[number]["id"]

const FEED_TAB: Record<FeedItem["type"], TabId> = { known: "sources", odoo: "sources", contradiction: "sources", rule: "rules", quote: "rules", handover: "actions" }

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-muted/60 px-3.5 py-3 text-sm text-muted-foreground">{children}</p>
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="px-0.5 text-xs font-medium text-muted-foreground">{children}</h3>
}

const unique = <T,>(items: T[], key: (item: T) => string) => [...new Map(items.map((i) => [key(i), i])).values()]

export function CardPanel({ cards, feed, messages, me, projectName, onUpdateFeed, activeId, flashId, leavingId, sharedId, undoTitle, onValidate, onIgnore, onEdit, onUndo, onClose }: {
  cards: DraftCard[]
  feed: FeedItem[]
  messages: Message[]
  me: ChatContextInfo | null
  projectName: string | null
  onUpdateFeed: (id: string, patch: { flagged?: boolean; backup?: string }) => void
  activeId: string | null
  flashId: string | null
  leavingId: string | null
  /** Card validated a moment ago, shown with a short success state. */
  sharedId: string | null
  /** Title of the card just ignored, while Undo is still possible. */
  undoTitle: string | null
  onValidate: (id: string) => void
  onIgnore: (id: string) => void
  onEdit: (id: string, patch: { title: string; fields: CardField[] }) => void
  onUndo: () => void
  onClose?: () => void
}) {
  const [tab, setTab] = useState<TabId>("context")
  const [seenActive, setSeenActive] = useState<string | null>(null)
  if (activeId !== seenActive) {
    setSeenActive(activeId)
    const target = activeId ? (cards.some((c) => c.id === activeId) ? "memory" : FEED_TAB[feed.find((f) => f.id === activeId)?.type ?? "known"]) : null
    if (target) setTab(target)
  }

  // Proposals waiting for Validate stay pinned on top; everything else is newest first.
  const toReview = cards.filter((c) => c.status === "proposed").length
  const orderedCards = [...cards.filter((c) => c.status === "proposed").reverse(), ...cards.filter((c) => c.status !== "proposed").sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))]
  const feedFor = (...types: FeedItem["type"][]) => feed.filter((f) => types.includes(f.type)).sort((a, b) => b.createdAt - a.createdAt)
  const renderFeed = (items: FeedItem[]) =>
    items.map((item) => <FeedCard key={item.id} item={item} active={item.id === activeId} flash={item.id === flashId} onUpdate={(patch) => onUpdateFeed(item.id, patch)} />)

  const assistant = messages.filter((m) => m.role === "assistant" && !m.error)
  const agents = unique(assistant.flatMap((m) => m.agents ?? []), (a) => a).map((name) => ({ name, specialty: AGENTS.find((d) => d.name === name)?.specialty ?? null, answers: assistant.filter((m) => m.agents?.includes(name)).length }))
  const sources = unique(assistant.flatMap((m) => m.sources ?? []), (s) => `${s.kind}:${s.title}`)
  const actions = unique(assistant.flatMap((m) => m.diagnostic?.actions ?? []), (a) => a)
  const counts: Partial<Record<TabId, number>> = { memory: toReview }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <h2 className="sr-only">Conversation panel{toReview > 0 ? `, ${toReview} card${toReview > 1 ? "s" : ""} to review` : ""}</h2>
      {onClose && (
        <div className="flex justify-end px-3 pt-2">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={onClose} aria-label="Close the conversation panel">
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)} className="min-h-0 flex-1 gap-0">
        <TabsList className="mx-3 mt-3 grid h-auto w-auto grid-cols-6 gap-0.5 p-0.5">
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="relative h-auto min-w-0 cursor-pointer flex-col gap-0.5 px-0.5 py-1.5 text-[10px]" title={t.label}>
              <t.icon className="h-4 w-4" />
              <span className="max-w-full truncate">{t.label}</span>
              {!!counts[t.id] && (
                <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-semibold text-primary-foreground" aria-hidden>
                  {counts[t.id]}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="context" className="space-y-3 overflow-y-auto p-4">
          {me ? (
            <dl className="space-y-3 text-sm">
              {[
                ["Member", me.userName || "You"],
                ["Company", me.companyName],
                ["Role", me.role.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())],
                ["Project", projectName ?? "None"],
                ["Answers in this conversation", String(assistant.length)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <Empty>Your context is not available right now.</Empty>
          )}
          <div className="flex gap-2.5 rounded-xl bg-muted/60 px-3.5 py-3 text-xs leading-5 text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>Nothing from a conversation becomes company knowledge until you validate a card.</p>
          </div>
        </TabsContent>

        <TabsContent value="agents" className="space-y-2 overflow-y-auto p-4">
          {agents.length === 0 ? (
            <Empty>No agent called yet. The ones that take part in an answer appear here.</Empty>
          ) : (
            agents.map((a) => (
              <div key={a.name} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-3 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-medium"><Bot className="h-4 w-4 shrink-0 text-primary" /><span className="truncate">{a.name}</span>{a.specialty && <span className="truncate text-xs font-normal text-muted-foreground">{a.specialty}</span>}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{a.answers} answer{a.answers > 1 ? "s" : ""}</span>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="sources" className="space-y-3 overflow-y-auto p-4">
          {sources.length === 0 && feedFor("known", "odoo", "contradiction").length === 0 ? (
            <Empty>No source cited yet. Knowledge items and Odoo records used in answers show up here.</Empty>
          ) : (
            <>
              {sources.length > 0 && (
                <section className="space-y-1.5">
                  <Heading>Cited in this conversation</Heading>
                  <ul className="space-y-1.5">
                    {sources.map((s) => (
                      <li key={`${s.kind}:${s.title}`} className="rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm">
                        <p className="font-medium leading-snug">{s.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{s.label ?? s.kind}{s.author ? ` · ${s.author}` : ""}{s.date ? ` · ${formatDate(s.date)}` : ""}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {renderFeed(feedFor("known", "odoo", "contradiction"))}
            </>
          )}
        </TabsContent>

        <TabsContent value="rules" className="space-y-3 overflow-y-auto p-4">
          {feedFor("rule", "quote").length === 0 ? (
            <Empty>
              No rule applied yet. Rules come from <Link href="/dashboard/rules" className="font-medium text-foreground underline-offset-2 hover:underline">Company rules</Link>: only approved versions count.
            </Empty>
          ) : (
            renderFeed(feedFor("rule", "quote"))
          )}
        </TabsContent>

        <TabsContent value="memory" className="space-y-3 overflow-y-auto p-4">
          {undoTitle && (
            <div role="status" className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2 text-xs animate-in fade-in slide-in-from-top-1 duration-200 motion-reduce:animate-none">
              <span className="min-w-0 truncate text-muted-foreground">Ignored &ldquo;{undoTitle}&rdquo;. Nothing was shared.</span>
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
          {orderedCards.length === 0 ? (
            <Empty>No proposal yet. When you share a method or a tool, My Kulsan suggests a card here. Nothing is shared until you click Validate.</Empty>
          ) : (
            orderedCards.map((c) => (
              <KnowledgeCard
                key={c.id}
                card={c}
                active={c.id === activeId}
                flash={c.id === flashId}
                leaving={c.id === leavingId}
                justShared={c.id === sharedId}
                onValidate={() => onValidate(c.id)}
                onIgnore={() => onIgnore(c.id)}
                onEdit={(patch) => onEdit(c.id, patch)}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="actions" className="space-y-3 overflow-y-auto p-4">
          {actions.length === 0 && cards.length === 0 && feedFor("handover").length === 0 ? (
            <Empty>No action yet. Suggested next steps and cards you validate appear here.</Empty>
          ) : (
            <>
              {actions.length > 0 && (
                <section className="space-y-1.5">
                  <Heading>Suggested next steps</Heading>
                  <ul className="space-y-1.5">
                    {actions.map((a) => (
                      <li key={a} className="flex gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm"><ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{a}</li>
                    ))}
                  </ul>
                </section>
              )}
              {cards.length > 0 && (
                <section className="space-y-1.5">
                  <Heading>Knowledge cards</Heading>
                  <ul className="space-y-1.5">
                    {cards.map((c) => (
                      <li key={c.id} className="rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm">
                        <p className="font-medium leading-snug">{c.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{c.status === "shared" ? "Validated and shared with your company" : "Proposed, waiting for your validation"}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {renderFeed(feedFor("handover"))}
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
