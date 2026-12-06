"use client"

import type { LucideIcon } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })
export const euros = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 })
export const formatDate = (iso: string) => dateFormat.format(new Date(iso))

export type Loaded<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; message: string }

/** Returns the JSON body, or the server's error message (offline mode, no company, 403…). */
export async function requestJson<T>(url: string, init?: RequestInit, fallback = "Something went wrong. Try again in a moment."): Promise<{ ok: true; data: T } | { ok: false; message: string; status: number }> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init })
    const data = await res.json().catch(() => null)
    if (res.ok && data) return { ok: true, data: data as T }
    return { ok: false, status: res.status, message: typeof data?.error === "string" ? data.error : fallback }
  } catch {
    return { ok: false, status: 0, message: fallback }
  }
}

export function postJson<T>(url: string, body?: unknown, fallback?: string) {
  return requestJson<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }, fallback)
}

export function PageHeader({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}

export function StateCard({ icon: Icon, title, message, children }: { icon: LucideIcon; title?: string; message: string; children?: React.ReactNode }) {
  return (
    <Card>
      <CardContent role="status" className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        {title && <p className="font-medium text-foreground">{title}</p>}
        <p className="max-w-md">{message}</p>
        {children}
      </CardContent>
    </Card>
  )
}

export const fieldClass =
  "h-9 w-full cursor-pointer rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
