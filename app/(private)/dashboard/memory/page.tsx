"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Library, Search, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { usePageTitle } from "@/hooks/use-page-title"
import { KIND_LABELS } from "@/components/assistant/api"
import type { KnownItem } from "@/lib/kulsan/types"

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })
const UNAVAILABLE = "The company memory is not available right now. Try again in a moment."

type State = { status: "loading" } | { status: "ready"; items: KnownItem[] } | { status: "error"; message: string }

export default function MemoryPage() {
  usePageTitle("Company memory")
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [state, setState] = useState<State>({ status: "loading" })

  // Server-side search, debounced so each keystroke does not hit the database.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/kulsan/knowledge${search ? `?q=${encodeURIComponent(search)}` : ""}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null)
        if (controller.signal.aborted) return
        if (res.ok && Array.isArray(data?.items)) setState({ status: "ready", items: data.items })
        else setState({ status: "error", message: typeof data?.error === "string" ? data.error : UNAVAILABLE })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error", message: UNAVAILABLE })
      })
    return () => controller.abort()
  }, [search])

  const items = state.status === "ready" ? state.items : []

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Company memory</h1>
        <p className="text-sm text-muted-foreground">Know-how your colleagues validated. My Kulsan answers from these cards only.</p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          aria-label="Search the company memory"
          placeholder="Search methods, rules, tools…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {state.status === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading the company memory…</p>}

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
            {search ? (
              <p className="text-sm text-muted-foreground">No validated card matches &ldquo;{search}&rdquo;.</p>
            ) : (
              <>
                <p className="font-medium">The company memory is empty for now</p>
                <p className="max-w-md text-sm text-muted-foreground">
                  Validate a card proposed by My Kulsan: tell it about a method, a rule or a tool you use, then click Validate in the panel.
                </p>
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
                  <p className="line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{item.excerpt}</p>
                  <p className="mt-auto pt-2 text-xs text-muted-foreground">
                    {item.author}
                    {item.team ? ` · ${item.team}` : ""}
                    {item.sourceRef ? ` · ${item.sourceRef}` : ""}
                    {item.validatedAt && (
                      <>
                        {" · Validated "}
                        <time dateTime={item.validatedAt}>{dateFormat.format(new Date(item.validatedAt))}</time>
                      </>
                    )}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
