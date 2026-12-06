"use client"

import { useCallback, useEffect, useState } from "react"
import { Bot } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { PageHeader, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import { STATUS_LABELS } from "@/lib/kulsan/agents"
import type { AgentView } from "@/lib/kulsan/agents-store"
import { cn } from "@/lib/utils"

interface AgentsData {
  agents: AgentView[]
  canConfigure: boolean
}

const UNAVAILABLE = "The agents are not available right now. Try again in a moment."
const STATUS_STYLES: Record<AgentView["status"], string> = {
  active: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  disabled: "bg-muted text-muted-foreground",
  unavailable: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  no_access: "bg-muted text-muted-foreground",
}

async function fetchData(): Promise<Loaded<AgentsData>> {
  const res = await requestJson<AgentsData>("/api/kulsan/agents", undefined, UNAVAILABLE)
  return res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.message }
}

export default function AgentsPage() {
  usePageTitle("Agents")
  const [state, setState] = useState<Loaded<AgentsData>>({ status: "loading" })
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => setState(await fetchData()), [])

  useEffect(() => {
    let cancelled = false
    fetchData().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function toggle(id: string, enabled: boolean) {
    setBusyId(id)
    setError(null)
    const res = await requestJson("/api/kulsan/agents", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, enabled }) }, "The change could not be saved. Try again in a moment.")
    setBusyId(null)
    if (!res.ok) return setError(res.message)
    await load()
  }

  const data = state.status === "ready" ? state.data : null

  return (
    <div className="space-y-6">
      <PageHeader title="Agents" description="The specialists My Kulsan calls on to answer. A company admin can turn each one off for the whole company." />

      {state.status === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the agents…
        </p>
      )}
      {state.status === "error" && <StateCard icon={Bot} message={state.message} />}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {data && (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.agents.map((a) => (
            <li key={a.id}>
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Bot className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-semibold leading-snug">{a.name}</h2>
                        <p className="text-xs text-muted-foreground">{a.specialty}</p>
                      </div>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLES[a.status])}>{STATUS_LABELS[a.status]}</span>
                  </div>
                  <p className="text-sm leading-6 text-muted-foreground">{a.description}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {a.skills.map((s) => (
                      <li key={s}>
                        <Badge variant="secondary" className="font-normal">
                          {s}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                  {a.statusReason && <p className="text-xs text-muted-foreground">{a.statusReason}</p>}
                  <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm">
                    <span className="text-xs text-muted-foreground">
                      {a.skills.length} skill{a.skills.length > 1 ? "s" : ""} · needs <code className="font-mono">{a.permission}</code>
                    </span>
                    {data.canConfigure && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                        {a.enabled ? "Enabled" : "Disabled"}
                        <Switch className="cursor-pointer" checked={a.enabled} disabled={busyId !== null} aria-label={`${a.enabled ? "Disable" : "Enable"} ${a.name}`} onCheckedChange={(v) => toggle(a.id, v)} />
                      </label>
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
