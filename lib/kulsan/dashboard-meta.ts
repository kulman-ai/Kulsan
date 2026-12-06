// Pure module: dashboard payload shared by server and client.
import type { ActivityEntry } from "./activity-meta"
import type { UsageDay } from "./usage-meta"

export interface CashWeek {
  /** Monday of the week, YYYY-MM-DD. Week 0 also holds everything already overdue. */
  week: string
  inflow: number
  outflow: number
  /** Cumulative net flow since today (receivables minus payables), not a bank balance. */
  cumulative: number
}

export type FinanceBlock =
  | { status: "not_connected" }
  | { status: "error"; message: string }
  | {
      status: "ok"
      currency: string | null
      receivable: number
      overdueReceivable: number
      overdueCount: number
      payable: number
      quotesSent: { count: number; amount: number }
      invoicedThisMonth: number
      forecast: CashWeek[]
      /** False when Odoo had more open invoices than were read: figures are a lower bound. */
      complete: boolean
    }

export interface DashboardData {
  userName: string
  usage: { series: UsageDay[]; totals: { tokens: number; costUsd: number; calls: number } }
  activity: ActivityEntry[] | null
  finance: FinanceBlock
}
