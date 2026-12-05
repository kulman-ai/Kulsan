"use client"

import { useMemo, useState } from "react"
import { AlertCircle, ChevronRight, ExternalLink, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { expandOdooAddress } from "@/lib/connectors/odoo-address"

const EMPTY = { url: "", db: "", username: "", apiKey: "" }

export function OdooConnectDialog({ open, onOpenChange, onConnected, initialUrl = "" }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConnected: (label: string) => void
  initialUrl?: string
}) {
  const [form, setForm] = useState(() => ({ ...EMPTY, url: initialUrl }))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // What the server will actually connect to, shown live so a short address is not a guess.
  const origin = useMemo(() => {
    if (!form.url.trim()) return null
    try {
      const value = expandOdooAddress(form.url)
      return new URL(value).hostname.includes(".") ? value : null
    } catch {
      return null
    }
  }, [form.url])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/connectors/odoo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, apiKey: form.apiKey.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "Could not connect to Odoo. Try again.")
        return
      }
      setForm(EMPTY)
      onConnected(data.label ?? "Odoo")
    } catch {
      setError("Network error. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Connect Odoo</DialogTitle>
          <DialogDescription>
            Read-only: KULSAN can read customers, quotes, invoices and products. Nothing is ever written to Odoo.
          </DialogDescription>
        </DialogHeader>

        <form id="odoo-connect" onSubmit={submit} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="odoo-url">1. Your Odoo address</Label>
            <Input
              id="odoo-url"
              required
              placeholder="mycompany.odoo.com"
              value={form.url}
              onChange={set("url")}
              autoComplete="url"
              inputMode="url"
              spellCheck={false}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              {origin ? <>KULSAN will connect to <span className="font-medium text-foreground">{origin}</span></> : "Copy it from your browser's address bar when Odoo is open."}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="odoo-key">2. An API key from Odoo</Label>
            <ol className="list-decimal space-y-0.5 pl-5 text-xs text-muted-foreground">
              <li>In Odoo, click your avatar, then <span className="text-foreground">My Preferences</span> (or My Profile).</li>
              <li>Open <span className="text-foreground">Account Security</span>, click <span className="text-foreground">New API Key</span> and name it “KULSAN”.</li>
              <li>Copy the key and paste it below. Odoo shows it only once.</li>
            </ol>
            {origin && (
              <Button asChild variant="outline" size="sm" className="mt-1">
                <a href={`${origin}/web`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  Open my Odoo
                </a>
              </Button>
            )}
            <Input id="odoo-key" type="password" required value={form.apiKey} onChange={set("apiKey")} autoComplete="off" placeholder="Paste the key here" className="mt-2" />
          </div>

          <details className="group rounded-md border border-border px-3 py-2">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground">
              <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" />
              Advanced: several databases or Odoo 18 and older
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="odoo-db">Database</Label>
                <Input id="odoo-db" placeholder="mycompany" value={form.db} onChange={set("db")} autoComplete="off" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="odoo-user">Login email</Label>
                <Input id="odoo-user" type="email" placeholder="you@company.com" value={form.username} onChange={set("username")} autoComplete="email" />
              </div>
            </div>
          </details>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button type="submit" form="odoo-connect" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Checking with Odoo..." : "Connect Odoo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
