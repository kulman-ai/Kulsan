// Server only: the My Kulsan agent (LiteLLM, OpenAI-compatible tool calling).
import { z } from "zod"
import { OdooError, searchOdoo, type OdooResource, type OdooSearchResult } from "@/lib/connectors/odoo"
import { loadOdooSession } from "@/lib/connectors/odoo-store"
import { KNOWLEDGE_KINDS, proposeKnowledge, retrieveKnowledge, type KulsanContext } from "./knowledge"
import { buildSystemPrompt, KULSAN_TOOLS } from "./prompt"
import { ACTIVE_RULE, HARNESS_VERSION, evaluateQuote } from "./rules"
import type { AskHistoryMessage, AskPanelItem, AskResponse, AskSource, KnownItem, OdooCardRow, OdooCardTotal } from "./types"

const MAX_ROUNDS = 5
const CALL_TIMEOUT_MS = 30_000
const MAX_HISTORY = 12
const MAX_PROPOSALS = 1

export class AgentError extends Error {
  constructor(public status: 502 | 503, message: string) {
    super(message)
  }
}

export function llmConfig() {
  const baseUrl = process.env.LITELLM_BASE_URL?.replace(/\/+$/, "")
  const apiKey = process.env.LITELLM_API_KEY
  if (!baseUrl || !apiKey) return null
  return { baseUrl, apiKey, model: process.env.KULSAN_MODEL || "claude-sonnet" }
}

interface ToolCall {
  id: string
  type: "function"
  function: { name: string; arguments: string }
}

type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string }

interface ChatResponse {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[]
}

async function chat(config: NonNullable<ReturnType<typeof llmConfig>>, messages: ChatMessage[], lastRound: boolean) {
  let res: Response
  try {
    res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        messages,
        tools: KULSAN_TOOLS,
        tool_choice: lastRound ? "none" : "auto",
        temperature: 0.2,
        max_tokens: 1200,
      }),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    })
  } catch (error) {
    console.error("[kulsan] LLM call failed:", error instanceof Error ? error.name : "unknown")
    throw new AgentError(502, "My Kulsan could not answer right now. Try again in a moment.")
  }
  if (!res.ok) {
    console.error("[kulsan] LLM call returned", res.status)
    throw new AgentError(502, "My Kulsan could not answer right now. Try again in a moment.")
  }
  const data = (await res.json()) as ChatResponse
  return data.choices?.[0]?.message ?? {}
}

const proposeArgs = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(4000),
  kind: z.enum(KNOWLEDGE_KINDS),
  reason: z.string().trim().max(300).optional(),
  onlyAuthorKnows: z.boolean().optional(),
})
const retrieveArgs = z.object({ query: z.string().trim().min(1).max(300) })
const ruleArgs = z.object({ key: z.string() })
const quoteArgs = z.object({ amountExclTax: z.coerce.number(), directCost: z.coerce.number() })
const odooArgs = z.object({
  resource: z.enum(["customers", "quotes", "invoices", "products"]),
  text: z.string().optional(),
  status: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
})
const ODOO_ROWS_FOR_MODEL = 20
const ODOO_ROWS_ON_CARD = 5
const UNPAID = new Set(["not_paid", "partial"])

/** Reduces an Odoo search to what the read-only panel card shows (amounts already computed in code). */
function odooCard(result: OdooSearchResult): { rows: OdooCardRow[]; totals: OdooCardTotal[] } {
  const str = (v: unknown) => (typeof v === "string" && v ? v : null)
  const num = (v: unknown) => (typeof v === "number" ? v : null)
  const due = result.resource === "invoices" && UNPAID.has(result.filters.status ?? "")
  const rows = result.rows.slice(0, ODOO_ROWS_ON_CARD).map<OdooCardRow>((r) => {
    switch (result.resource) {
      case "invoices":
        return { name: str(r.name) ?? "-", detail: str(r.partner_id), amount: num(due ? r.amount_residual : r.amount_total), status: str(r.payment_state) }
      case "quotes":
        return { name: str(r.name) ?? "-", detail: str(r.partner_id), amount: num(r.amount_total), status: str(r.state) }
      case "products":
        return { name: str(r.name) ?? "-", detail: str(r.default_code), amount: num(r.list_price), status: null }
      default:
        return { name: str(r.name) ?? "-", detail: str(r.city), amount: null, status: null }
    }
  })
  const field = result.resource === "invoices" ? (due ? "amount_residual" : "amount_total") : result.resource === "quotes" ? "amount_total" : null
  const label = due ? "Total due" : result.resource === "invoices" ? "Total invoiced" : "Total"
  const totals = field ? result.totals.map((t) => ({ label, amount: t.sums[field] ?? 0, currency: t.currency })) : []
  return { rows, totals }
}

const contradictionArgs = z.object({ topic: z.string().trim().min(1).max(200), a: z.coerce.number().int(), b: z.coerce.number().int() })

export interface AskInput {
  message: string
  history: AskHistoryMessage[]
  attachments: string[]
  skill?: string
}

export async function askKulsan(ctx: KulsanContext, input: AskInput): Promise<AskResponse> {
  const config = llmConfig()
  if (!config) throw new AgentError(503, "The AI is not configured")

  // Every numbered source of this answer, in citation order: retrieved items and the active rule.
  const sources: (AskSource & { item?: KnownItem })[] = []
  const panel: AskPanelItem[] = []
  let proposals = 0
  let ruleUsed = false

  const numberItem = (item: KnownItem) => {
    const existing = sources.find((s) => s.id === item.id)
    if (existing) return existing.n
    const n = sources.length + 1
    sources.push({ n, id: item.id, title: item.title, author: item.author, kind: item.kind, sourceRef: item.sourceRef, date: item.validatedAt, item })
    return n
  }

  const ruleSource = () => {
    const id = `rule:${ACTIVE_RULE.key}:v${ACTIVE_RULE.version}`
    const existing = sources.find((s) => s.id === id)
    if (existing) return existing.n
    const n = sources.length + 1
    sources.push({ n, id, title: `${ACTIVE_RULE.label} ${ACTIVE_RULE.value} %`, author: `Harness ${HARNESS_VERSION}`, kind: "rule", sourceRef: "Harness", date: ACTIVE_RULE.approvedAt })
    return n
  }

  const odooSource = (result: OdooSearchResult) => {
    const id = `odoo:${result.resource}:${JSON.stringify(result.filters)}`
    const existing = sources.find((s) => s.id === id)
    if (existing) return { n: existing.n, id }
    const n = sources.length + 1
    const f = result.filters
    const detail = [f.text && `"${f.text}"`, f.status, f.dateFrom && `from ${f.dateFrom}`, f.dateTo && `to ${f.dateTo}`].filter(Boolean).join(", ")
    sources.push({ n, id, title: `Odoo · ${result.label}${detail ? ` (${detail})` : ""}`, author: "Odoo", kind: "odoo", sourceRef: "Odoo", date: new Date().toISOString().slice(0, 10) })
    return { n, id }
  }

  const markRuleUsed = () => {
    if (!ruleUsed) panel.push({ type: "rule", key: ACTIVE_RULE.key, version: ACTIVE_RULE.version })
    ruleUsed = true
    return ruleSource()
  }

  async function runTool(name: string, rawArgs: string): Promise<unknown> {
    let args: unknown
    try {
      args = JSON.parse(rawArgs || "{}")
    } catch {
      return { error: "Arguments are not valid JSON." }
    }
    switch (name) {
      case "retrieveKnowledge": {
        const parsed = retrieveArgs.safeParse(args)
        if (!parsed.success) return { error: "query is required." }
        const items = await retrieveKnowledge(ctx, parsed.data.query, 5)
        if (items.length === 0) return { items: [], note: "No validated item matches. Do not guess." }
        return { items: items.map((item) => ({ n: numberItem(item), title: item.title, kind: item.kind, author: item.author, team: item.team, source: item.sourceRef, validatedAt: item.validatedAt, content: item.excerpt })) }
      }
      case "proposeCard": {
        const parsed = proposeArgs.safeParse(args)
        if (!parsed.success) return { error: "title, content, kind and reason are required; kind must be one of " + KNOWLEDGE_KINDS.join(", ") }
        if (proposals >= MAX_PROPOSALS) return { error: "Only 1 card can be proposed per answer." }
        proposals += 1
        const { title, content, kind, reason, onlyAuthorKnows } = parsed.data
        const row = await proposeKnowledge(ctx, { title, content, kind, reason: reason ?? null, sourceRef: "My Kulsan chat" })
        panel.push({ type: "proposal", knowledgeId: row.id, title: row.title, content: row.content, kind: row.kind, reason: row.reason })
        if (onlyAuthorKnows && kind === "tool") panel.push({ type: "handover", tool: row.title })
        return { id: row.id, status: "proposed", note: "Waiting for the user's Validate click. Nothing is shared yet." }
      }
      case "getActiveRule": {
        const parsed = ruleArgs.safeParse(args)
        if (!parsed.success || parsed.data.key !== ACTIVE_RULE.key) return { error: `Unknown rule. Available key: ${ACTIVE_RULE.key}.` }
        const n = markRuleUsed()
        return { n, ...ACTIVE_RULE, harnessVersion: HARNESS_VERSION }
      }
      case "evaluateQuote": {
        const parsed = quoteArgs.safeParse(args)
        if (!parsed.success) return { error: "amountExclTax and directCost must be numbers." }
        const result = evaluateQuote(parsed.data.amountExclTax, parsed.data.directCost)
        if ("error" in result) return result
        const n = markRuleUsed()
        const key = `${result.amountExclTax}-${result.directCost}`
        if (!panel.some((p) => p.type === "quote" && `${p.amount}-${p.cost}` === key)) {
          panel.push({ type: "quote", amount: result.amountExclTax, cost: result.directCost, margin: result.margin, threshold: result.threshold, admissible: result.verdict === "admissible" })
        }
        return { ...result, ruleSource: n, harnessVersion: HARNESS_VERSION }
      }
      case "flagContradiction": {
        const parsed = contradictionArgs.safeParse(args)
        if (!parsed.success) return { error: "topic, a and b are required." }
        const a = sources.find((s) => s.n === parsed.data.a)?.item
        const b = sources.find((s) => s.n === parsed.data.b)?.item
        if (!a || !b || a.id === b.id) return { error: "a and b must be 2 different retrieved items." }
        panel.push({ type: "contradiction", topic: parsed.data.topic, sides: [a, b] })
        return { ok: true }
      }
      case "searchOdoo": {
        const parsed = odooArgs.safeParse(args)
        if (!parsed.success) return { error: "resource must be one of customers, quotes, invoices, products." }
        // The Odoo account is always the signed-in user's, never something the model chose.
        const session = await loadOdooSession(ctx.userId)
        if (!session) return { error: "Odoo is not connected. The user can connect it in Connectors." }
        const { resource, ...filters } = parsed.data
        let result: OdooSearchResult
        try {
          result = await searchOdoo(session, resource as OdooResource, filters, ODOO_ROWS_FOR_MODEL)
        } catch (error) {
          if (error instanceof OdooError) return { error: error.message }
          throw error
        }
        const { n, id } = odooSource(result)
        if (!panel.some((p) => p.type === "odoo" && p.key === id)) {
          panel.push({ type: "odoo", key: id, resource: result.resource, label: result.label, count: result.count, totalsComplete: result.totalsComplete, ...odooCard(result) })
        }
        return {
          n,
          source: "Odoo",
          resource: result.resource,
          filters: result.filters,
          count: result.count,
          rows: result.rows,
          totals: result.totals,
          totalsComplete: result.totalsComplete,
          note: result.count > result.rows.length ? `Only the first ${result.rows.length} of ${result.count} rows are listed; totals cover all matches${result.totalsComplete ? "" : " up to 1000"}.` : undefined,
        }
      }
      default:
        return { error: `Unknown tool ${name}.` }
    }
  }

  const history = input.history.slice(-MAX_HISTORY).map<ChatMessage>((m) => ({ role: m.role, content: m.text.slice(0, 4000) }))
  const extras = [
    input.skill ? `[The user picked the skill "${input.skill}".]` : "",
    input.attachments.length ? `[Attached files, names only, content not available: ${input.attachments.join(", ")}]` : "",
  ].filter(Boolean)

  const messages: ChatMessage[] = [
    { role: "system", content: buildSystemPrompt({ userName: ctx.userName, today: new Date().toISOString().slice(0, 10) }) },
    ...history,
    { role: "user", content: [input.message || "(no text)", ...extras].join("\n\n") },
  ]

  let text = ""
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const reply = await chat(config, messages, round === MAX_ROUNDS)
    const calls = reply.tool_calls ?? []
    if (calls.length === 0 || round === MAX_ROUNDS) {
      text = reply.content?.trim() ?? ""
      break
    }
    messages.push({ role: "assistant", content: reply.content ?? null, tool_calls: calls })
    for (const call of calls) {
      let result: unknown
      try {
        result = await runTool(call.function.name, call.function.arguments)
      } catch (error) {
        console.error("[kulsan] tool failed:", call.function.name, error instanceof Error ? error.message : "unknown")
        result = { error: "The tool failed. Tell the user calmly and do not guess." }
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) })
    }
  }

  if (!text) text = "I could not put an answer together this time. Could you rephrase your question?"

  const cited = new Set([...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))
  const citedSources = sources.filter((s) => cited.has(s.n))
  const contradicted = new Set(panel.flatMap((p) => (p.type === "contradiction" ? p.sides.map((s) => s.id) : [])))
  for (const s of citedSources) {
    if (s.item && !contradicted.has(s.id)) panel.push({ type: "known", item: s.item })
  }

  return {
    message: text,
    sources: citedSources.map(({ item: _item, ...s }) => s),
    panel,
    harnessVersion: HARNESS_VERSION,
  }
}
