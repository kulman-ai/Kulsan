"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { AlertCircle, ArrowLeft, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { usePageTitle } from "@/hooks/use-page-title"
import { cn } from "@/lib/utils"
import { OdooConnectDialog } from "@/components/connectors/odoo-connect-dialog"

type Resource = "customers" | "quotes" | "invoices" | "products"

const TABS: { id: Resource; label: string }[] = [
  { id: "customers", label: "Customers" },
  { id: "quotes", label: "Quotes & orders" },
  { id: "invoices", label: "Invoices" },
  { id: "products", label: "Products" },
]

const COLUMN_LABELS: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  city: "City",
  country_id: "Country",
  partner_id: "Customer",
  date_order: "Date",
  invoice_date: "Date",
  amount_untaxed: "Excl. tax",
  amount_total: "Total",
  amount_residual: "Left to pay",
  state: "Status",
  payment_state: "Payment",
  default_code: "Reference",
  list_price: "Sale price",
  standard_price: "Cost",
}

const MONEY = new Set(["amount_untaxed", "amount_total", "amount_residual", "list_price", "standard_price"])

const STATUS_LABELS: Record<string, { label: string; tone: "green" | "amber" | "gray" | "red" }> = {
  draft: { label: "Quotation", tone: "gray" },
  sent: { label: "Quotation sent", tone: "amber" },
  sale: { label: "Sales order", tone: "green" },
  done: { label: "Locked", tone: "green" },
  cancel: { label: "Cancelled", tone: "red" },
  paid: { label: "Paid", tone: "green" },
  in_payment: { label: "In payment", tone: "amber" },
  partial: { label: "Partially paid", tone: "amber" },
  not_paid: { label: "Not paid", tone: "red" },
  reversed: { label: "Reversed", tone: "gray" },
}

const TONES = {
  green: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  amber: "bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200",
  red: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  gray: "bg-muted text-muted-foreground",
}

const money = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Cell({ field, value }: { field: string; value: unknown }) {
  if (value === false || value === null || value === undefined || value === "") return <span className="text-muted-foreground">—</span>
  // Odoo many2one fields arrive as [id, display name].
  if (Array.isArray(value)) return <>{String(value[1] ?? value[0])}</>
  if (field === "state" || field === "payment_state") {
    const s = STATUS_LABELS[String(value)] ?? { label: String(value), tone: "gray" as const }
    return <Badge className={cn("font-normal hover:bg-inherit", TONES[s.tone])}>{s.label}</Badge>
  }
  if (MONEY.has(field) && typeof value === "number") return <span className="tabular-nums">{money.format(value)}</span>
  if ((field === "date_order" || field === "invoice_date") && typeof value === "string") return <>{value.slice(0, 10)}</>
  return <>{String(value)}</>
}

export default function OdooDataPage() {
  usePageTitle("Odoo data")
  const [tab, setTab] = useState<Resource>("customers")
  const [fields, setFields] = useState<string[]>([])
  const [rows, setRows] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ message: string; status: number; code?: string; origin?: string } | null>(null)
  const [reconnectOpen, setReconnectOpen] = useState(false)

  const load = useCallback(async (resource: Resource) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/connectors/odoo/data?resource=${resource}&limit=100`, { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError({
          message: data.error ?? "Could not read Odoo.",
          status: res.status,
          code: data.code,
          origin: typeof data.origin === "string" && URL.parse(data.origin)?.protocol === "https:" ? data.origin : undefined,
        })
        setRows([])
        return
      }
      setFields(data.fields)
      setRows(data.rows)
    } catch {
      setError({ message: "Network error. Check your connection and try again.", status: 0 })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(tab)
  }, [tab, load])

  const columns = fields.filter((f) => f !== "id")

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/dashboard/connectors" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            Connectors
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">Odoo data</h1>
          <p className="text-muted-foreground">Live, read-only view of your Odoo. Nothing is copied or changed in Odoo.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => load(tab)} disabled={loading}>
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      <div role="tablist" aria-label="Odoo data" className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card className="py-0">
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reading Odoo...
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <AlertCircle className="h-6 w-6 text-destructive" />
              <p role="alert" className="max-w-md text-sm">{error.message}</p>
              {error.origin && <p className="text-sm text-muted-foreground">{new URL(error.origin).hostname}</p>}
              <div className="flex flex-wrap justify-center gap-2">
                {(error.code === "not_connected" || error.code === "credentials" || error.code === "instance_unavailable" || error.status === 401) && (
                  <Button size="sm" onClick={() => setReconnectOpen(true)}>
                    {error.code === "not_connected" ? "Connect Odoo" : "Reconnect Odoo"}
                  </Button>
                )}
                {error.origin && error.code === "instance_unavailable" && (
                  <Button asChild size="sm" variant="outline">
                    <a href={error.origin} target="_blank" rel="noopener noreferrer">Open Odoo</a>
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => load(tab)}>Try again</Button>
              </div>
            </div>
          ) : rows.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">No records in Odoo for this tab yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {columns.map((f) => (
                      <TableHead key={f} className={cn(MONEY.has(f) && "text-right")}>{COLUMN_LABELS[f] ?? f}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, i) => (
                    <TableRow key={String(row.id ?? i)}>
                      {columns.map((f) => (
                        <TableCell key={f} className={cn(MONEY.has(f) && "text-right")}>
                          <Cell field={f} value={row[f]} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      {!loading && !error && rows.length > 0 && (
        <p className="text-xs text-muted-foreground">Showing the {rows.length} most recent records.</p>
      )}
      {reconnectOpen && (
        <OdooConnectDialog
          open
          initialUrl={error?.origin}
          onOpenChange={setReconnectOpen}
          onConnected={() => {
            setReconnectOpen(false)
            void load(tab)
          }}
        />
      )}
    </div>
  )
}
