// Server only: quote check against the active harness rule (RM8).
import { and, desc, eq } from "drizzle-orm"
import { db } from "@/db"
import { quotes } from "@/db/schema"
import { getActiveRule, type ActiveRule } from "./harness"
import type { KulsanContext } from "./knowledge"
import { evaluateMargin, type MarginEvaluation } from "./rules"

export interface QuoteCheck extends MarginEvaluation {
  rule: { label: string; value: number; version: number } | null
}

export interface QuoteRow extends QuoteCheck {
  id: string
  reference: string
  customerName: string
  createdAt: string
}

const ruleSummary = (rule: ActiveRule | null) => (rule ? { label: rule.label, value: rule.value, version: rule.version } : null)

/** `preloaded` lets a caller that already read the active rule skip a second query. */
export async function evaluateQuote(
  ctx: KulsanContext,
  input: { amountExclTax: number; directCost: number },
  preloaded?: ActiveRule | null,
): Promise<QuoteCheck | { error: string }> {
  const rule = preloaded === undefined ? await getActiveRule(ctx, "min_gross_margin") : preloaded
  const result = evaluateMargin(input.amountExclTax, input.directCost, rule)
  if ("error" in result) return result
  return { ...result, rule: ruleSummary(rule) }
}

export async function evaluateStoredQuote(ctx: KulsanContext, id: string): Promise<QuoteRow | null> {
  const quote = await db.query.quotes.findFirst({ where: and(eq(quotes.id, id), eq(quotes.companyId, ctx.companyId)) })
  if (!quote) return null
  const check = await evaluateQuote(ctx, { amountExclTax: Number(quote.amountExclTax), directCost: Number(quote.directCost) })
  if ("error" in check) return null
  return { ...check, id: quote.id, reference: quote.reference, customerName: quote.customerName, createdAt: quote.createdAt.toISOString() }
}

/** Every row is recomputed from the rule active right now, so an approval flips verdicts on the next load. */
export async function listQuotes(ctx: KulsanContext): Promise<{ rule: QuoteCheck["rule"]; quotes: QuoteRow[] }> {
  const [rule, rows] = await Promise.all([
    getActiveRule(ctx, "min_gross_margin"),
    db.select().from(quotes).where(eq(quotes.companyId, ctx.companyId)).orderBy(desc(quotes.createdAt)).limit(100),
  ])
  const list: QuoteRow[] = []
  for (const q of rows) {
    const check = evaluateMargin(Number(q.amountExclTax), Number(q.directCost), rule)
    if ("error" in check) continue
    list.push({ ...check, rule: ruleSummary(rule), id: q.id, reference: q.reference, customerName: q.customerName, createdAt: q.createdAt.toISOString() })
  }
  return { rule: ruleSummary(rule), quotes: list }
}

export async function createQuote(ctx: KulsanContext, input: { reference: string; customerName: string; amountExclTax: number; directCost: number }) {
  const [row] = await db
    .insert(quotes)
    .values({ companyId: ctx.companyId, createdBy: ctx.userId, ...input })
    .returning({ id: quotes.id })
  return row
}
