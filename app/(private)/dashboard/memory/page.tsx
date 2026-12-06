"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Archive, ArchiveRestore, History, Library, Pencil, Search, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { fieldClass, formatDate, requestJson } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import { KIND_LABELS } from "@/components/assistant/api"
import {
  CATEGORY_LABELS,
  KNOWLEDGE_CATEGORIES,
  KNOWLEDGE_VISIBILITIES,
  parseLocalDocument,
  VISIBILITY_LABELS,
  type KnowledgeCategory,
  type KnowledgeVersionView,
  type KnowledgeVisibility,
} from "@/lib/kulsan/knowledge-meta"
import type { KnownItem } from "@/lib/kulsan/types"

const UNAVAILABLE = "The company memory is not available right now. Try again in a moment."

interface MemoryData {
  items: KnownItem[]
  canEdit: boolean
  canArchive: boolean
  canSeeHistory: boolean
}

type State = { status: "loading" } | { status: "ready"; data: MemoryData } | { status: "error"; message: string }
type Panel = { type: "history"; item: KnownItem } | { type: "edit"; item: KnownItem } | null

function HistoryDialog({ item, onClose }: { item: KnownItem; onClose: () => void }) {
  const [versions, setVersions] = useState<KnowledgeVersionView[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    requestJson<{ versions: KnowledgeVersionView[] }>(`/api/kulsan/knowledge/${item.id}/versions`, undefined, "The history is not available right now.").then((res) => {
      if (cancelled) return
      if (res.ok) setVersions(res.data.versions)
      else setError(res.message)
    })
    return () => {
      cancelled = true
    }
  }, [item.id])

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription>{item.title}</DialogDescription>
        </DialogHeader>
        {!versions && !error && <p role="status" className="text-sm text-muted-foreground">Loading the history…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {versions && (
          <ol className="space-y-4">
            {versions.map((v) => (
              <li key={v.version} className="space-y-1 rounded-xl border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold">v{v.version}</span>
                  {v.current && <Badge>Current</Badge>}
                  <span className="text-xs text-muted-foreground">
                    {v.current ? "Last change" : "Saved"} <time dateTime={v.createdAt}>{formatDate(v.createdAt)}</time>
                    {!v.current && ` · replaced by ${v.editedBy}`}
                  </span>
                </div>
                <p className="font-medium">{v.title}</p>
                <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{v.content}</p>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  )
}

function EditDialog({ item, onClose, onSaved }: { item: KnownItem; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(item.title)
  const [content, setContent] = useState("")
  const [category, setCategory] = useState<KnowledgeCategory>((item.category as KnowledgeCategory) ?? "general")
  const [visibility, setVisibility] = useState<KnowledgeVisibility>((item.visibility as KnowledgeVisibility) ?? "company")
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The list only carries an excerpt: load the full current content before editing.
  useEffect(() => {
    let cancelled = false
    requestJson<{ versions: KnowledgeVersionView[] }>(`/api/kulsan/knowledge/${item.id}/versions`, undefined, "The card could not be loaded.").then((res) => {
      if (cancelled) return
      if (res.ok) {
        setContent(res.data.versions[0]?.content ?? item.excerpt)
        setReady(true)
      } else setError(res.message)
    })
    return () => {
      cancelled = true
    }
  }, [item.id, item.excerpt])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await requestJson(`/api/kulsan/knowledge/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, content, category, visibility }) }, "The card could not be saved. Try again in a moment.")
    setBusy(false)
    if (!res.ok) return setError(res.message)
    onSaved()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Edit card</DialogTitle>
            <DialogDescription>The previous content stays in the version history.</DialogDescription>
          </DialogHeader>
          <Input aria-label="Title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea aria-label="Content" required maxLength={4000} rows={8} value={content} disabled={!ready} onChange={(e) => setContent(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <select aria-label="Category" className={fieldClass} value={category} onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}>
              {KNOWLEDGE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
              ))}
            </select>
            <select aria-label="Visibility" className={fieldClass} value={visibility} onChange={(e) => setVisibility(e.target.value as KnowledgeVisibility)}>
              {KNOWLEDGE_VISIBILITIES.map((v) => (
                <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
              ))}
            </select>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || !ready}>{busy ? "Saving…" : "Save new version"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function MemoryPage() {
  usePageTitle("Company memory")
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [visibility, setVisibility] = useState("")
  const [archived, setArchived] = useState(false)
  const [reload, setReload] = useState(0)
  const [panel, setPanel] = useState<Panel>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [state, setState] = useState<State>({ status: "loading" })

  // Server-side search, debounced so each keystroke does not hit the database.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (search) params.set("q", search)
    if (category) params.set("category", category)
    if (visibility) params.set("visibility", visibility)
    if (archived) params.set("archived", "1")
    fetch(`/api/kulsan/knowledge?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null)
        if (controller.signal.aborted) return
        if (res.ok && Array.isArray(data?.items)) setState({ status: "ready", data })
        else setState({ status: "error", message: typeof data?.error === "string" ? data.error : UNAVAILABLE })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error", message: UNAVAILABLE })
      })
    return () => controller.abort()
  }, [search, category, visibility, archived, reload])

  const refresh = useCallback(() => setReload((n) => n + 1), [])

  async function setItemArchived(item: KnownItem, next: boolean) {
    setBusyId(item.id)
    setActionError(null)
    const res = await requestJson(`/api/kulsan/knowledge/${item.id}/archive`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archived: next }) }, "The card could not be changed. Try again in a moment.")
    setBusyId(null)
    if (!res.ok) return setActionError(res.message)
    refresh()
  }

  const data = state.status === "ready" ? state.data : null
  const items = data?.items ?? []
  const filtered = Boolean(search || category || visibility)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Company memory</h1>
          <p className="text-sm text-muted-foreground">Know-how your colleagues validated. My Kulsan answers from these cards only.</p>
        </div>
        <Button asChild variant="outline" size="sm" className="w-fit">
          <Link href="/dashboard/memory/contributions">My contributions</Link>
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_11rem_11rem_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" aria-label="Search the company memory" placeholder="Search methods, rules, tools…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
        </div>
        <select aria-label="Filter by category" className={fieldClass} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {KNOWLEDGE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
          ))}
        </select>
        <select aria-label="Filter by visibility" className={fieldClass} value={visibility} onChange={(e) => setVisibility(e.target.value)}>
          <option value="">All visibilities</option>
          {KNOWLEDGE_VISIBILITIES.map((v) => (
            <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
          ))}
        </select>
        {data?.canSeeHistory && (
          <Button type="button" variant={archived ? "default" : "outline"} className="cursor-pointer" aria-pressed={archived} onClick={() => setArchived((a) => !a)}>
            <Archive aria-hidden="true" />
            Archived
          </Button>
        )}
      </div>

      {state.status === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading the company memory…</p>}
      {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}

      {state.status === "error" && (
        <Card>
          <CardContent role="status" className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
            <Library className="size-6" aria-hidden="true" />
            <p>{state.message}</p>
          </CardContent>
        </Card>
      )}

      {state.status === "ready" && items.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            {archived ? (
              <p className="text-sm text-muted-foreground">No archived card.</p>
            ) : filtered ? (
              <p className="text-sm text-muted-foreground">No validated card matches these filters.</p>
            ) : (
              <>
                <p className="font-medium">The company memory is empty for now</p>
                <p className="max-w-md text-sm text-muted-foreground">Validate a card proposed by My Kulsan: tell it about a method, a rule or a tool you use, then click Validate in the panel.</p>
                <Button asChild size="sm">
                  <Link href="/dashboard/assistant">Open My Kulsan</Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {items.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.id}>
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-2 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold leading-snug">{item.title}</h2>
                    <Badge variant="secondary" className="shrink-0">{KIND_LABELS[item.kind] ?? "Knowledge"}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" className="font-normal">{CATEGORY_LABELS[item.category as KnowledgeCategory] ?? item.category}</Badge>
                    <Badge variant="outline" className="font-normal">{VISIBILITY_LABELS[item.visibility as KnowledgeVisibility] ?? item.visibility}</Badge>
                    <Badge variant="outline" className="font-mono font-normal">v{item.version ?? 1}</Badge>
                  </div>
                  <p className="line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{item.excerpt}</p>
                  <p className="mt-auto pt-2 text-xs text-muted-foreground">
                    {item.author}
                    {item.team ? ` · ${item.team}` : ""}
                    {item.sourceRef && !parseLocalDocument(item.sourceRef) ? ` · ${item.sourceRef}` : ""}
                    {parseLocalDocument(item.sourceRef) && (
                      <>
                        {" · "}
                        <a href={item.sourceRef ?? undefined} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                          Open the {parseLocalDocument(item.sourceRef)?.type === "xlsx" ? "Excel file" : "PDF"}
                        </a>
                      </>
                    )}
                    {item.validatedAt && (
                      <>
                        {" · Validated "}
                        <time dateTime={item.validatedAt}>{formatDate(item.validatedAt)}</time>
                      </>
                    )}
                  </p>
                  {(data?.canSeeHistory || data?.canEdit || data?.canArchive) && (
                    <div className="flex flex-wrap gap-2 border-t pt-3">
                      {data.canSeeHistory && (
                        <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => setPanel({ type: "history", item })}>
                          <History aria-hidden="true" />
                          History
                        </Button>
                      )}
                      {data.canEdit && !item.archived && (
                        <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => setPanel({ type: "edit", item })}>
                          <Pencil aria-hidden="true" />
                          Edit
                        </Button>
                      )}
                      {data.canArchive && (
                        <Button size="sm" variant="ghost" className="cursor-pointer" disabled={busyId !== null} onClick={() => setItemArchived(item, !item.archived)}>
                          {item.archived ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
                          {item.archived ? "Restore" : "Archive"}
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {panel?.type === "history" && <HistoryDialog item={panel.item} onClose={() => setPanel(null)} />}
      {panel?.type === "edit" && (
        <EditDialog
          item={panel.item}
          onClose={() => setPanel(null)}
          onSaved={() => {
            setPanel(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}
