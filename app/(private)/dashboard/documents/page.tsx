"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { ExternalLink, FileText, FolderOpen, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { usePageTitle } from "@/hooks/use-page-title"
import { documentProviders, isDocumentProvider } from "@/lib/storage/document-library-types"
import type { DocumentLibrary } from "@/lib/storage/document-library-types"

const api = "/api/documents-storage"
const messages: Record<string, string> = {
  busy: "This account is already syncing or is no longer connected.",
  cancelled: "The connection was cancelled.",
  invalid_state: "The connection expired. Start again from this page.",
  not_configured: "This provider is not available on this environment.",
  reconnect: "Access has expired. Connect this account again to restore its documents.",
  too_large: "This account has more than 20,000 documents. Its previous import was kept.",
  unavailable: "The document library is temporarily unavailable. Try again.",
}
const pageSize = 50

async function readLibrary(signal?: AbortSignal): Promise<DocumentLibrary> {
  const response = await fetch(api, { cache: "no-store", signal })
  if (!response.ok) throw new Error("unavailable")
  return response.json()
}

export default function DocumentPage() {
  usePageTitle("Document")
  const [library, setLibrary] = useState<DocumentLibrary | null>(null)
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [limit, setLimit] = useState(pageSize)

  const act = useCallback(async (id: string, action: "sync" | "disconnect") => {
    setPending(id)
    setMessage("")
    try {
      const response = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      })
      const result = await response.json()
      setLibrary(await readLibrary())
      if (!response.ok) setMessage(messages[result.error] ?? messages.unavailable)
    } catch {
      setMessage(messages.unavailable)
    } finally {
      setPending(null)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const url = new URL(window.location.href)
    const linked = url.searchParams.get("linked")
    const error = url.searchParams.get("error")
    void readLibrary(controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setLibrary(result)
      if (linked || error) {
        url.searchParams.delete("linked")
        url.searchParams.delete("error")
        window.history.replaceState(window.history.state, "", url)
      }
      if (error) setMessage(messages[error] ?? "The account could not be connected. Try again.")
      if (linked && result.accounts.some((account) => account.id === linked)) void act(linked, "sync")
    }).catch(() => {
      if (!controller.signal.aborted) setMessage(messages.unavailable)
    })
    return () => controller.abort()
  }, [act])

  const documents = useMemo(() => {
    const search = query.trim().toLocaleLowerCase()
    return (library?.accounts ?? []).flatMap((account) => account.documents
      .filter((document) => document.name.toLocaleLowerCase().includes(search))
      .map((document) => ({ ...document, account })))
      .sort((left, right) => (right.modifiedAt ?? "").localeCompare(left.modifiedAt ?? "") || left.name.localeCompare(right.name))
  }, [library, query])

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Document</h1>
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="font-semibold">Connected accounts</h2>
            <p className="text-sm text-muted-foreground">Connect your storage accounts to bring their file links into this library.</p>
          </div>
          {library && (
            <div className="flex flex-wrap gap-2">
              {Object.entries(documentProviders).map(([provider, name]) =>
                isDocumentProvider(provider) && library.available.includes(provider) ? (
                  <Button key={provider} variant="outline" asChild>
                    <a href={`/api/documents-storage/connect/${provider}`}>Connect {name}</a>
                  </Button>
                ) : <Button key={provider} variant="outline" disabled>{name} unavailable</Button>
              )}
            </div>
          )}
          {!!library?.accounts.length && (
            <ul className="divide-y rounded-md border">
              {library.accounts.map((account) => (
                <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{account.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {documentProviders[account.provider]} · {account.needsConnection ? "Reconnect to sync" :
                        account.syncedAt ? `${account.documents.length} files` : "Waiting for first sync"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button type="button" size="sm" variant="outline" disabled={pending !== null || account.needsConnection}
                      onClick={() => void act(account.id, "sync")}>
                      <RefreshCw className={pending === account.id ? "animate-spin" : ""} aria-hidden="true" />
                      {pending === account.id ? "Working…" : "Sync"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" disabled={pending !== null}
                      onClick={() => {
                        if (window.confirm("Remove this account and its file links from KULSAN?")) void act(account.id, "disconnect")
                      }}>
                      Disconnect
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
          {!library && !message && <p role="status" className="text-sm text-muted-foreground">Loading document library…</p>}
        </CardContent>
      </Card>

      {library && (
        <Card>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <h2 className="font-semibold">Your files</h2>
            {(query || documents.length > 0) && (
              <Input type="search" aria-label="Search files" placeholder="Search files"
                value={query} onChange={(event) => {
                  setQuery(event.target.value)
                  setLimit(pageSize)
                }} />
            )}
            {documents.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
                <FolderOpen className="size-6" aria-hidden="true" />
                <p>{query ? "No files match your search." : "Files from your connected accounts will appear here."}</p>
              </div>
            ) : (
              <ul className="divide-y rounded-md border">
                {documents.slice(0, limit).map((document) => (
                  <li key={`${document.account.id}:${document.id}`}>
                    <a href={document.url} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-sm p-3 hover:bg-muted focus-visible:outline-2">
                      <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{document.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {documentProviders[document.account.provider]} · {document.account.email}
                        </p>
                      </div>
                      <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {limit < documents.length && (
              <Button type="button" variant="outline" onClick={() => setLimit(limit + pageSize)}>Show more files</Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
