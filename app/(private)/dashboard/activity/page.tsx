"use client"

import { useEffect, useState } from "react"
import { Activity } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { fieldClass, PageHeader, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import { ACTIVITY_TYPES, ACTIVITY_TYPE_LABELS, type ActivityPage, type ActivityType } from "@/lib/kulsan/activity-meta"

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

export default function ActivityPage() {
  usePageTitle("Activity")
  const [type, setType] = useState("")
  const [member, setMember] = useState("")
  const [page, setPage] = useState(1)
  const [state, setState] = useState<Loaded<ActivityPage>>({ status: "loading" })

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams({ page: String(page) })
    if (type) params.set("type", type)
    if (member) params.set("member", member)
    requestJson<ActivityPage>(`/api/kulsan/activity?${params}`, undefined, "The activity journal is not available right now. Try again in a moment.").then((res) => {
      if (!cancelled) setState(res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.message })
    })
    return () => {
      cancelled = true
    }
  }, [type, member, page])

  const data = state.status === "ready" ? state.data : null
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  return (
    <div className="space-y-6">
      <PageHeader title="Activity" description="Who changed what in your company workspace: people, agents, company memory and rules." />

      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
        <select
          aria-label="Filter by type"
          className={fieldClass}
          value={type}
          onChange={(e) => {
            setType(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All types</option>
          {ACTIVITY_TYPES.map((t) => (
            <option key={t} value={t}>{ACTIVITY_TYPE_LABELS[t as ActivityType]}</option>
          ))}
        </select>
        <select
          aria-label="Filter by member"
          className={fieldClass}
          value={member}
          onChange={(e) => {
            setMember(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All members</option>
          {data?.members.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </div>

      {state.status === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading the activity…</p>}
      {state.status === "error" && <StateCard icon={Activity} message={state.message} />}
      {data && data.entries.length === 0 && (
        <StateCard icon={Activity} title="No activity yet" message={type || member ? "Nothing matches these filters." : "Validated cards, rule decisions, agent changes and role changes show up here."} />
      )}

      {data && data.entries.length > 0 && (
        <>
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y">
                {data.entries.map((e) => (
                  <li key={e.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{e.message}</p>
                      <p className="text-xs text-muted-foreground">
                        {e.actor} · {ACTIVITY_TYPE_LABELS[e.type as ActivityType] ?? e.type}
                      </p>
                    </div>
                    <time dateTime={e.createdAt} className="shrink-0 text-xs text-muted-foreground">
                      {dateTime.format(new Date(e.createdAt))}
                    </time>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              Page {data.page} of {pages} · {data.total} event{data.total > 1 ? "s" : ""}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="cursor-pointer" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" className="cursor-pointer" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
