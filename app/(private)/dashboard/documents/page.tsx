"use client"

import { Suspense, useEffect, useState, type FormEvent } from "react"
import { useSearchParams } from "next/navigation"
import { Cloud, ExternalLink, FileText, Folder, Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { usePageTitle } from "@/hooks/use-page-title"

type Location =
  | { view: "onedrive"; folder?: string }
  | { view: "sites"; q?: string }
  | { view: "libraries"; site: string }
  | { view: "library"; drive: string; folder?: string }
type Step = { title: string; location: Location }
type DocumentItem = {
  id: string
  name: string
  kind: "file" | "folder" | "site" | "library"
  url: string | null
  modifiedAt: string | null
  size: number | null
}
type DocumentPage = { items: DocumentItem[]; cursor: string | null }

const oneDriveRoot: Step = { title: "OneDrive", location: { view: "onedrive" } }
const sharePointRoot: Step = { title: "SharePoint", location: { view: "sites" } }
const connectUrl = "/api/documents-storage/connect/microsoft-sharepoint"
const errors: Record<string, string> = {
  not_connected: "Connect your Microsoft work or school account to browse your files.",
  not_configured: "Microsoft storage hasn’t been enabled for this KULSAN environment. Contact your administrator.",
  reconnect: "Your Microsoft connection has expired. Connect again to continue.",
  forbidden: "Microsoft denied access. Check your permissions or reconnect your Microsoft account.",
  not_found: "Microsoft couldn’t find this location. If OneDrive isn’t provisioned for your account, you can still search SharePoint.",
  rate_limited: "Microsoft is receiving too many requests. Wait a moment and try again.",
  unauthorized: "Your KULSAN session has expired. Sign in again to continue.",
  invalid_request: "This document location or page has expired. Return to the source and try again.",
  unavailable: "Microsoft documents couldn’t be loaded. Try again.",
}

function documentLocation(item: DocumentItem, current: Location): Location | null {
  switch (item.kind) {
    case "site": return { view: "libraries", site: item.id }
    case "library": return { view: "library", drive: item.id }
    case "folder":
      return current.view === "library"
        ? { view: "library", drive: current.drive, folder: item.id }
        : { view: "onedrive", folder: item.id }
    default: return null
  }
}

function fileDetails(item: DocumentItem) {
  const date = item.modifiedAt ? new Date(item.modifiedAt) : null
  const parts: string[] = []
  if (date && Number.isFinite(date.getTime())) {
    parts.push(date.toLocaleDateString("en-US", { dateStyle: "medium" }))
  }
  if (item.kind === "file" && item.size !== null) {
    parts.push(new Intl.NumberFormat("en-US", {
      style: "unit", unit: "kilobyte", unitDisplay: "short", maximumFractionDigits: 1,
    }).format(item.size / 1000))
  }
  return parts.join(" · ")
}

function MicrosoftDocuments() {
  const callbackError = useSearchParams().has("error")
  const [trail, setTrail] = useState<Step[]>([oneDriveRoot])
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<DocumentItem[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [pageCursor, setPageCursor] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const location = trail[trail.length - 1].location
  const idleSearch = location.view === "sites" && !location.q
  const onSharePoint = location.view !== "onedrive"
  const connectionError = error === "not_connected" || error === "reconnect" || error === "not_configured"

  useEffect(() => {
    if (idleSearch) return
    const request = new AbortController()
    const params = pageCursor
      ? new URLSearchParams({ cursor: pageCursor })
      : new URLSearchParams(Object.entries(location))

    async function loadDocuments() {
      try {
        const response = await fetch(`/api/documents-storage/microsoft?${params}`, {
          cache: "no-store",
          signal: request.signal,
        })
        if (!response.ok) {
          const failure: { code?: string } = await response.json()
          if (!request.signal.aborted) setError(failure.code || "unavailable")
          return
        }
        const page: DocumentPage = await response.json()
        if (request.signal.aborted) return
        setItems((previous) => pageCursor
          ? [...previous, ...page.items.filter((item) => !previous.some((entry) => entry.id === item.id))]
          : page.items)
        setCursor(page.cursor)
      } catch {
        if (!request.signal.aborted) setError("unavailable")
      } finally {
        if (!request.signal.aborted) setLoading(false)
      }
    }

    void loadDocuments()
    return () => request.abort()
  }, [attempt, idleSearch, location, pageCursor])

  function navigate(steps: Step[]) {
    const next = steps[steps.length - 1].location
    setLoading(next.view !== "sites" || Boolean(next.q))
    setItems([])
    setCursor(null)
    setPageCursor(null)
    setError(null)
    setTrail(steps)
    setAttempt((previous) => previous + 1)
  }

  function searchSites(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const term = query.trim()
    if (term) navigate([sharePointRoot, { title: term, location: { view: "sites", q: term } }])
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Cloud className="size-5" aria-hidden /> Microsoft 365</CardTitle>
        <CardDescription>Browse OneDrive files and SharePoint libraries you can access with your Microsoft account.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {callbackError && <p role="alert" className="text-sm text-destructive">Microsoft couldn’t connect. Check your consent and try again.</p>}

        {connectionError ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground" role="status">{errors[error]}</p>
            {error !== "not_configured" && (
              <Button asChild><a href={connectUrl}>{error === "reconnect" ? "Reconnect Microsoft" : "Connect Microsoft"}</a></Button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Document source">
              <Button variant={onSharePoint ? "outline" : "default"} aria-pressed={!onSharePoint} onClick={() => navigate([oneDriveRoot])}>OneDrive</Button>
              <Button variant={onSharePoint ? "default" : "outline"} aria-pressed={onSharePoint} onClick={() => navigate([sharePointRoot])}>SharePoint</Button>
            </div>

            {location.view === "sites" && (
              <form className="flex max-w-lg flex-wrap gap-2 sm:flex-nowrap" onSubmit={searchSites}>
                <Input aria-label="SharePoint site name" placeholder="Search SharePoint sites" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} required />
                <Button type="submit" variant="outline"><Search className="size-4" aria-hidden /> Search</Button>
              </form>
            )}

            {trail.length > 1 && (
              <nav aria-label="Document location">
                <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {trail.map((step, index) => (
                    <li key={index} className="flex items-center gap-2">
                      {index > 0 && <span aria-hidden>/</span>}
                      {index === trail.length - 1
                        ? <span className="break-all font-medium text-foreground" aria-current="location">{step.title}</span>
                        : <Button variant="link" className="h-auto p-0" onClick={() => navigate(trail.slice(0, index + 1))}>{step.title}</Button>}
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            {error && (
              <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <p>{errors[error] ?? errors.unavailable}</p>
                {error === "forbidden"
                  ? <Button asChild variant="outline" size="sm"><a href={connectUrl}>Reconnect Microsoft</a></Button>
                  : <Button variant="outline" size="sm" onClick={() => {
                    setLoading(true)
                    setError(null)
                    setAttempt((previous) => previous + 1)
                  }}>Try again</Button>}
              </div>
            )}

            {loading && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> Loading documents…</p>}
            {!loading && !error && items.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {idleSearch ? "Enter a site name to find its document libraries." : "No files or folders were found in this location."}
              </p>
            )}

            {items.length > 0 && (
              <ul className="divide-y rounded-md border" aria-label="Microsoft documents">
                {items.map((item) => {
                  const target = documentLocation(item, location)
                  const Icon = target ? Folder : FileText
                  const details = fileDetails(item)
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                        <div className="min-w-0">
                          {target
                            ? <button type="button" className="block max-w-full truncate text-left text-sm font-medium hover:underline" onClick={() => navigate([...trail, { title: item.name, location: target }])}>{item.name}</button>
                            : <p className="truncate text-sm font-medium" title={item.name}>{item.name}</p>}
                          {details && <p className="truncate text-xs text-muted-foreground">{details}</p>}
                        </div>
                      </div>
                      {item.url && (
                        <Button asChild variant="ghost" size="sm" className="shrink-0">
                          <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.name} in Microsoft`}>
                            <ExternalLink className="size-4" aria-hidden /><span className="hidden sm:inline">Open</span>
                          </a>
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {cursor && !loading && !error && (
              <Button variant="outline" onClick={() => {
                setLoading(true)
                setPageCursor(cursor)
                setAttempt((previous) => previous + 1)
              }}>Load more</Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

export default function DocumentsPage() {
  usePageTitle("Documents")
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">Documents</h1>
      <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading documents…</p>}>
        <MicrosoftDocuments />
      </Suspense>
    </div>
  )
}
