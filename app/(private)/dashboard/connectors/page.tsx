"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BarChart3, CheckCircle2, Circle, Database, Loader2, Plug, Search, Unplug } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { usePageTitle } from "@/hooks/use-page-title"
import { notify } from "@/lib/notify"
import { useConfirm } from "@/hooks/use-confirm"
import { OdooConnectDialog } from "@/components/connectors/odoo-connect-dialog"

// ─── Brand logos (inline SVG, no external request) ───────────────────────────

function NotionLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4.46 4.21c.75.6 1.03.56 2.43.47l13.2-.8c.28 0 .05-.28-.05-.32l-2.19-1.59c-.42-.32-.98-.7-2.05-.6L3.02 2.3c-.47.05-.56.28-.38.47l1.82 1.44zm.8 3.08v13.9c0 .74.37 1.02 1.21.98l14.51-.84c.84-.05.93-.56.93-1.16V6.36c0-.6-.23-.93-.74-.88l-15.17.88c-.56.05-.74.33-.74.93zm14.33.74c.1.42 0 .84-.42.89l-.7.14v10.26c-.61.33-1.17.52-1.63.52-.75 0-.94-.24-1.5-.94l-4.57-7.19v6.96l1.45.33s0 .84-1.17.84l-3.22.19c-.1-.19 0-.65.32-.75l.84-.23V9.86L7.83 9.77c-.1-.42.14-1.02.79-1.07l3.46-.23 4.76 7.28V9.3l-1.21-.14c-.1-.51.28-.89.75-.93l3.21-.2z"
      />
    </svg>
  )
}

function GitHubLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z"
      />
    </svg>
  )
}

function MicrosoftLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
      <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
      <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
      <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
    </svg>
  )
}

function GoogleDriveLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <path fill="#0066DA" d="M2.3 18.6l1 1.7c.2.4.5.7.8.9l3.5-6.1H.6c0 .4.1.8.3 1.1l1.4 2.4z" />
      <path fill="#00AC47" d="M12 8.1L8.5 2c-.3.2-.6.5-.8.9L.9 14c-.2.4-.3.7-.3 1.1h7l4.4-7z" />
      <path fill="#EA4335" d="M19.9 21.2c.3-.2.6-.5.8-.9l.4-.7 1.9-3.3c.2-.4.3-.7.3-1.1h-7l1.5 2.9 2.1 3.1z" />
      <path fill="#00832D" d="M12 8.1L15.5 2c-.3-.2-.7-.3-1.1-.3H9.6c-.4 0-.8.1-1.1.3L12 8.1z" />
      <path fill="#2684FC" d="M16.4 15.1H7.6l-3.5 6.1c.3.2.7.3 1.1.3h13.6c.4 0 .8-.1 1.1-.3l-3.5-6.1z" />
      <path fill="#FFBA00" d="M19.9 8.5l-3.2-5.6c-.2-.4-.5-.7-.8-.9L12 8.1l4.4 7h7c0-.4-.1-.8-.3-1.1l-3.2-5.5z" />
    </svg>
  )
}

function OdooLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <circle cx="12" cy="12" r="7.5" fill="none" stroke="#714B67" strokeWidth="3.5" />
    </svg>
  )
}

function DropboxLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <path
        fill="#0061FF"
        d="M6 2 0 5.8l6 3.9 6-3.9L6 2zm12 0-6 3.8 6 3.9 6-3.9L18 2zM0 13.6l6 3.9 6-3.9-6-3.9-6 3.9zm18-3.9-6 3.9 6 3.9 6-3.9-6-3.9zM6 18.8l6 3.9 6-3.9-6-3.9-6 3.9z"
      />
    </svg>
  )
}

// ─── Data ─────────────────────────────────────────────────────────────────────

type ConnectorScope = "group" | "personal"

interface Connector {
  id: string
  name: string
  description: string
  scope: ConnectorScope
  logo: ReactNode
}

const CONNECTORS: Connector[] = [
  {
    id: "notion",
    name: "Notion",
    scope: "group",
    logo: <NotionLogo />,
    description:
      "Connect your Notion workspace: you choose in Notion which pages your agents can read (specs, documents). Everyone connects with their own account.",
  },
  {
    id: "github",
    name: "GitHub",
    scope: "group",
    logo: <GitHubLogo />,
    description:
      "Connect your GitHub account: repositories, pull requests and CI, so the dev team works with your permissions. Everyone connects with their own account.",
  },
  {
    id: "microsoft-365",
    name: "Microsoft 365",
    scope: "group",
    logo: <MicrosoftLogo />,
    description:
      "Connect your Microsoft account: SharePoint / OneDrive files, calendar and mail (read and drafts, never sending). Shared documents remain team resources.",
  },
  {
    id: "dataforseo",
    name: "DataForSEO",
    scope: "group",
    logo: <BarChart3 className="h-6 w-6 text-blue-600" />,
    description:
      "Link your company's DataForSEO account: rankings, keywords and SEO analysis for your agents. Uses the API credentials from app.dataforseo.com (API Access).",
  },
  {
    id: "odoo",
    name: "Odoo",
    scope: "group",
    logo: <OdooLogo />,
    description:
      "Connect your company's Odoo: customers, quotes, sales orders and invoices, read-only, so your agents work with real figures. Takes 1 minute: your Odoo address and an API key.",
  },
  {
    id: "google-drive",
    name: "Google Drive",
    scope: "personal",
    logo: <GoogleDriveLogo />,
    description:
      "Connect your Google Drive: your agents read the files and folders you share with them. Only you can see what is connected here.",
  },
  {
    id: "dropbox",
    name: "Dropbox",
    scope: "personal",
    logo: <DropboxLogo />,
    description:
      "Connect your Dropbox: your agents read the files and folders you share with them. Only you can see what is connected here.",
  },
]

const SECTIONS: { scope: ConnectorScope; title: string; description: string }[] = [
  {
    scope: "group",
    title: "Group connectors",
    description:
      "Resources shared across your whole company: a common token (Notion / GitHub) or team sites (SharePoint).",
  },
  {
    scope: "personal",
    title: "Personal connectors",
    description: "Your own accounts. What you connect here stays private to you.",
  },
]

interface ConnectionInfo {
  provider: string
  connectedAt: string
  label: string | null
}

interface ConnectorsResponse {
  connections: ConnectionInfo[]
  configured: Record<string, boolean>
}

// Notion (OAuth) and Odoo (API key) work end to end; the other cards still show "coming soon".
const LIVE_CONNECTORS = new Set(["notion", "odoo"])

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: "You cancelled the authorization.",
  invalid_state: "The connection link expired. Please try again.",
  session_mismatch: "Your session changed during the connection. Please try again.",
  not_configured: "This connector is not configured yet.",
  token_exchange_failed: "The provider refused the connection. Please try again.",
}

async function fetchConnectors(): Promise<ConnectorsResponse> {
  const res = await fetch("/api/connectors", { cache: "no-store" })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

// ─── Components ───────────────────────────────────────────────────────────────

function ConnectorCard({ connector, connection, busy, onConnect, onDisconnect }: {
  connector: Connector
  connection: ConnectionInfo | undefined
  busy: boolean
  onConnect: (connector: Connector) => void
  onDisconnect: (connector: Connector) => void
}) {
  const connected = Boolean(connection)
  const canDisconnect = connected && LIVE_CONNECTORS.has(connector.id)
  return (
    <Card className="py-0">
      <CardContent className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-background">
              {connector.logo}
            </div>
            <div className="flex flex-col">
              <span className="font-semibold">{connector.name}</span>
              {connection?.label && (
                <span className="text-xs text-muted-foreground">{connection.label}</span>
              )}
            </div>
          </div>
          {connected ? (
            <Badge className="gap-1 bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-900/30 dark:text-green-300">
              <CheckCircle2 className="h-3 w-3" />
              Connected
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
              <Circle className="h-3 w-3" />
              Not connected
            </Badge>
          )}
        </div>
        <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{connector.description}</p>
        {connected && connector.id === "odoo" && (
          <Button asChild className="w-full">
            <Link href="/dashboard/connectors/odoo">
              <Database className="mr-2 h-4 w-4" />
              View Odoo data
            </Link>
          </Button>
        )}
        {canDisconnect ? (
          <Button variant="outline" className="w-full" disabled={busy} onClick={() => onDisconnect(connector)}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unplug className="mr-2 h-4 w-4" />}
            Disconnect
          </Button>
        ) : (
          <Button variant="outline" className="w-full" disabled={busy} onClick={() => onConnect(connector)}>
            <Plug className="mr-2 h-4 w-4" />
            {connected ? "Manage" : "Connect"}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ConnectorsPage() {
  usePageTitle("Connectors")
  const router = useRouter()
  const confirm = useConfirm()
  const [query, setQuery] = useState("")
  const [data, setData] = useState<ConnectorsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [odooOpen, setOdooOpen] = useState(false)

  const load = useCallback(
    () =>
      fetchConnectors()
        .then(setData)
        .catch(() => notify.error("Could not load your connectors."))
        .finally(() => setLoading(false)),
    [],
  )

  useEffect(() => {
    load()
  }, [load])

  // OAuth callback result arrives in the query string once, then is cleaned from the URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const connected = params.get("connected")
    const error = params.get("error")
    if (!connected && !error) return
    const name = CONNECTORS.find((c) => c.id === (connected ?? params.get("provider")))?.name ?? "The connector"
    if (connected) {
      notify.success(`${name} connected.`)
    } else if (error) {
      notify.error(`${name} connection failed.`, { description: ERROR_MESSAGES[error] ?? "Please try again." })
    }
    router.replace("/dashboard/connectors")
  }, [router])

  const connectionsById = useMemo(() => {
    const map = new Map<string, ConnectionInfo>()
    for (const c of data?.connections ?? []) map.set(c.provider, c)
    return map
  }, [data])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return CONNECTORS
    return CONNECTORS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
    )
  }, [query])

  const handleConnect = (connector: Connector) => {
    if (!LIVE_CONNECTORS.has(connector.id)) {
      notify.info(`${connector.name} connection is coming soon.`)
      return
    }
    if (connector.id === "odoo") {
      setOdooOpen(true)
      return
    }
    if (!data?.configured[connector.id]) {
      notify.warning(`${connector.name} is not configured yet. An admin must add it in API Management.`)
      return
    }
    setBusyId(connector.id)
    // Full navigation on purpose: the API route answers with a redirect to Notion.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/api/documents-storage/connect/${connector.id}`
  }

  const handleDisconnect = async (connector: Connector) => {
    const ok = await confirm({
      title: `Disconnect ${connector.name}?`,
      description: "Your agents will no longer be able to read this source. You can reconnect at any time.",
      confirmLabel: "Disconnect",
      cancelLabel: "Cancel",
      destructive: true,
    })
    if (!ok) return
    setBusyId(connector.id)
    try {
      const res = await fetch(`/api/connectors/${connector.id}`, { method: "DELETE" })
      if (!res.ok && res.status !== 404) throw new Error(String(res.status))
      notify.success(`${connector.name} disconnected.`)
      await load()
    } catch {
      notify.error(`Could not disconnect ${connector.name}.`)
    } finally {
      setBusyId(null)
    }
  }

  const connectedCount = CONNECTORS.filter((c) => connectionsById.has(c.id)).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
          <Plug className="h-7 w-7" />
          Connectors
        </h1>
        <p className="text-muted-foreground">
          All your document sources in one place: group (company) connectors and personal connectors.
        </p>
      </div>

      {/* Summary */}
      <Card className="py-0">
        <CardContent className="flex items-center gap-3 p-4">
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <span className="font-semibold">Loading connectors...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
              <span className="font-semibold">
                {connectedCount} {connectedCount === 1 ? "source" : "sources"} connected
              </span>
            </>
          )}
        </CardContent>
      </Card>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a connector..."
          className="pl-9"
          aria-label="Search a connector"
        />
      </div>

      {/* Sections */}
      {SECTIONS.map((section) => {
        const items = filtered.filter((c) => c.scope === section.scope)
        if (items.length === 0) return null
        return (
          <section key={section.scope} className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{section.title}</h2>
              <p className="text-sm text-muted-foreground">{section.description}</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((connector) => (
                <ConnectorCard
                  key={connector.id}
                  connector={connector}
                  connection={connectionsById.get(connector.id)}
                  busy={loading || busyId === connector.id}
                  onConnect={handleConnect}
                  onDisconnect={handleDisconnect}
                />
              ))}
            </div>
          </section>
        )
      })}

      <OdooConnectDialog
        open={odooOpen}
        onOpenChange={setOdooOpen}
        onConnected={(label) => {
          setOdooOpen(false)
          notify.success(`Odoo connected: ${label}.`)
          load()
        }}
      />

      {filtered.length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">No connector matches “{query}”.</p>
      )}
    </div>
  )
}
