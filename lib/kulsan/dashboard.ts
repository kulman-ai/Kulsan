import { OdooError, readOdoo, searchOdoo, type OdooSession } from "@/lib/connectors/odoo"
import { loadOdooSession } from "@/lib/connectors/odoo-store"
import { listActivity } from "./activity"
import type { CashWeek, DashboardData, FinanceBlock } from "./dashboard-meta"
import type { KulsanContext } from "./knowledge"
import { usageSeries } from "./usage"

const FORECAST_WEEKS = 13
const OPEN_ITEMS_CAP = 1000
const ACTIVITY_ON_DASHBOARD = 8

const round2 = (n: number) => Math.round(n * 100) / 100
const isoDay = (d: Date) => d.toISOString().slice(0, 10)

function mondayOf(d: Date) {
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  m.setUTCDate(m.getUTCDate() - ((m.getUTCDay() + 6) % 7))
  return m
}

/**
 * Weekly cash flow forecast from open invoices: each signed residual (customer > 0, vendor < 0)
 * lands in the week of its due date; anything already overdue or without a due date lands in week 0.
 */
export function buildForecast(items: { due: string | null; amount: number }[], today = new Date()): CashWeek[] {
  const start = mondayOf(today)
  const weeks: CashWeek[] = Array.from({ length: FORECAST_WEEKS }, (_, i) => ({
    week: isoDay(new Date(start.getTime() + i * 7 * 86_400_000)),
    inflow: 0,
    outflow: 0,
    cumulative: 0,
  }))
  for (const item of items) {
    const due = item.due ? new Date(`${item.due}T00:00:00Z`) : null
    const index = due && !Number.isNaN(due.getTime()) ? Math.floor((due.getTime() - start.getTime()) / (7 * 86_400_000)) : 0
    if (index >= FORECAST_WEEKS) continue
    const week = weeks[Math.max(0, index)]
    if (item.amount >= 0) week.inflow += item.amount
    else week.outflow += -item.amount
  }
  let running = 0
  for (const w of weeks) {
    w.inflow = round2(w.inflow)
    w.outflow = round2(w.outflow)
    running += w.inflow - w.outflow
    w.cumulative = round2(running)
  }
  return weeks
}

async function financeBlock(session: OdooSession): Promise<FinanceBlock> {
  const today = new Date()
  const todayIso = isoDay(today)
  const monthStart = `${todayIso.slice(0, 7)}-01`
  const [openRows, quotes, invoiced] = await Promise.all([
    readOdoo(session, "open_items", OPEN_ITEMS_CAP),
    searchOdoo(session, "quotes", { status: "sent" }, 1),
    searchOdoo(session, "invoices", { dateFrom: monthStart, dateTo: todayIso }, 1),
  ])

  const items = openRows.map((r) => ({
    due: typeof r.invoice_date_due === "string" ? r.invoice_date_due : null,
    amount: Number(r.amount_residual_signed) || 0,
  }))
  let receivable = 0
  let payable = 0
  let overdueReceivable = 0
  let overdueCount = 0
  for (const item of items) {
    if (item.amount >= 0) {
      receivable += item.amount
      if (item.due && item.due < todayIso) {
        overdueReceivable += item.amount
        overdueCount++
      }
    } else payable += -item.amount
  }

  const sum = (totals: { sums: Record<string, number> }[], field: string) => totals.reduce((s, t) => s + (t.sums[field] ?? 0), 0)
  return {
    status: "ok",
    currency: quotes.totals[0]?.currency ?? invoiced.totals[0]?.currency ?? null,
    receivable: round2(receivable),
    overdueReceivable: round2(overdueReceivable),
    overdueCount,
    payable: round2(payable),
    quotesSent: { count: quotes.count, amount: round2(sum(quotes.totals, "amount_total")) },
    invoicedThisMonth: round2(sum(invoiced.totals, "amount_total")),
    forecast: buildForecast(items, today),
    complete: openRows.length < OPEN_ITEMS_CAP,
  }
}

export async function getDashboard(ctx: KulsanContext): Promise<DashboardData> {
  const [usage, activity, finance] = await Promise.all([
    usageSeries(ctx.companyId, 30),
    // The journal is permission-gated: a role without access simply gets no feed.
    listActivity(ctx, { page: 1 })
      .then((page) => page.entries.slice(0, ACTIVITY_ON_DASHBOARD))
      .catch(() => null),
    loadOdooSession(ctx.userId)
      .then(async (session): Promise<FinanceBlock> => (session ? financeBlock(session) : { status: "not_connected" }))
      .catch((error): FinanceBlock => {
        if (error instanceof OdooError) return { status: "error", message: error.message }
        console.error("[kulsan] dashboard finance failed:", error instanceof Error ? error.message : "unknown")
        return { status: "error", message: "Your Odoo figures could not be read right now." }
      }),
  ])
  return { userName: ctx.userName, usage, activity, finance }
}
