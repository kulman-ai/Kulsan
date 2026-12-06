import { and, eq, gte, sql } from "drizzle-orm"
import { db } from "@/db"
import { kulsanLlmUsage } from "@/db/schema"
import type { UsageDay } from "./usage-meta"

/** Who a LiteLLM call is made for: tags the request (LiteLLM / Langfuse traces) and attributes its cost. */
export interface UsageMeta {
  companyId: string
  userId: string
  purpose: "answer" | "routing"
}

export interface UsageRecord {
  model: string
  promptTokens: number
  completionTokens: number
  costUsd: number
  latencyMs: number
  ok: boolean
}

/** Request fields LiteLLM forwards to its spend logs and to Langfuse (trace user, session, tags). */
export function litellmTags(meta: UsageMeta | undefined) {
  if (!meta) return {}
  return {
    user: meta.companyId,
    metadata: {
      tags: ["app:kulman", `company:${meta.companyId}`, `purpose:${meta.purpose}`],
      trace_user_id: meta.userId,
      generation_name: `my-kulsan-${meta.purpose}`,
    },
  }
}

/** Never blocks or breaks an answer: a failed insert is only logged. */
export async function recordUsage(meta: UsageMeta | undefined, usage: UsageRecord) {
  if (!meta) return
  try {
    await db.insert(kulsanLlmUsage).values({
      companyId: meta.companyId,
      userId: meta.userId,
      purpose: meta.purpose,
      model: usage.model.slice(0, 100),
      promptTokens: Math.max(0, Math.round(usage.promptTokens || 0)),
      completionTokens: Math.max(0, Math.round(usage.completionTokens || 0)),
      costUsd: Number.isFinite(usage.costUsd) ? Math.max(0, usage.costUsd) : 0,
      latencyMs: Math.round(usage.latencyMs),
      ok: usage.ok,
    })
  } catch (error) {
    console.error("[kulsan] usage not recorded:", error instanceof Error ? error.message : "unknown")
  }
}


/** Daily series for the company over the last `days` days, with empty days filled with zeros. */
export async function usageSeries(companyId: string, days = 30): Promise<{ series: UsageDay[]; totals: { tokens: number; costUsd: number; calls: number } }> {
  const since = new Date(Date.now() - (days - 1) * 86_400_000)
  since.setUTCHours(0, 0, 0, 0)
  const day = sql<string>`to_char(date_trunc('day', ${kulsanLlmUsage.createdAt}), 'YYYY-MM-DD')`
  const rows = await db
    .select({
      date: day,
      tokens: sql<number>`coalesce(sum(${kulsanLlmUsage.promptTokens} + ${kulsanLlmUsage.completionTokens}), 0)::int`,
      costUsd: sql<number>`coalesce(sum(${kulsanLlmUsage.costUsd}), 0)::float8`,
      calls: sql<number>`count(*)::int`,
    })
    .from(kulsanLlmUsage)
    .where(and(eq(kulsanLlmUsage.companyId, companyId), gte(kulsanLlmUsage.createdAt, since)))
    .groupBy(day)
  const byDate = new Map(rows.map((r) => [r.date, r]))
  const series: UsageDay[] = []
  for (let i = 0; i < days; i++) {
    const d = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10)
    const r = byDate.get(d)
    series.push({ date: d, tokens: Number(r?.tokens ?? 0), costUsd: Number(r?.costUsd ?? 0), calls: Number(r?.calls ?? 0) })
  }
  const totals = series.reduce((t, d) => ({ tokens: t.tokens + d.tokens, costUsd: t.costUsd + d.costUsd, calls: t.calls + d.calls }), { tokens: 0, costUsd: 0, calls: 0 })
  return { series, totals }
}
