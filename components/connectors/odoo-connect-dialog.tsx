"use client"

import { useState } from "react"
import { AlertCircle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function OdooConnectDialog({ open, onOpenChange, onConnected }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConnected: (label: string) => void
}) {
  const [form, setForm] = useState({ url: "", db: "", username: "", apiKey: "" })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/connectors/odoo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "Could not connect to Odoo. Try again.")
        return
      }
      setForm({ url: "", db: "", username: "", apiKey: "" })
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
            Read-only: your agents can read customers, quotes, invoices and products. Nothing is ever written to Odoo.
          </DialogDescription>
        </DialogHeader>

        <form id="odoo-connect" onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="odoo-url">Odoo address</Label>
            <Input id="odoo-url" type="url" required placeholder="https://mycompany.odoo.com" value={form.url} onChange={set("url")} autoComplete="url" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="odoo-key">API key</Label>
            <Input id="odoo-key" type="password" required value={form.apiKey} onChange={set("apiKey")} autoComplete="off" />
            <p className="text-xs text-muted-foreground">
              In Odoo: your avatar → My Preferences → Account Security → New API Key. Give it a name such as “KULSAN”.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="odoo-db">Database <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id="odoo-db" placeholder="mycompany" value={form.db} onChange={set("db")} autoComplete="off" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="odoo-user">Login email <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id="odoo-user" type="email" placeholder="you@company.com" value={form.username} onChange={set("username")} autoComplete="email" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Database and email are only needed if your server hosts several databases, or runs Odoo 18 or older.
          </p>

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
