import type { AskHistoryMessage, AskMode, AskResponse, AskSource, KnownItem, LeaderAnswer } from "@/lib/kulsan/types"
import type { Reply } from "./mock-brain"
import type { CompanyCard, DraftCard, FeedDraft, Skill, Source } from "./types"

export const KIND_LABELS: Record<string, string> = {
  method: "Method",
  rule: "Rule",
  tool: "Tool",
  figure: "Figure",
  workaround: "Workaround",
  improvement: "Improvement",
}

const kindLabel = (kind: string) => KIND_LABELS[kind] ?? "Knowledge"

export type AskResult =
  | { kind: "ok"; reply: Reply }
  | { kind: "demo" }
  | { kind: "error"; message: string }

const CALM_ERROR = "I could not reach My Kulsan just now. Your message is safe: try again in a moment."

function toSource(source: AskSource): Source {
  const kind = source.kind === "rule" ? "rule" : source.kind === "odoo" ? "odoo" : "knowledge"
  return {
    id: source.n,
    title: source.title,
    author: source.author,
    kind,
    date: source.date,
    label: kind === "odoo" ? "Odoo" : kindLabel(source.kind),
  }
}

function toCompanyCard(item: KnownItem): CompanyCard {
  return {
    id: item.id,
    title: item.title,
    author: item.author,
    team: item.team || kindLabel(item.kind),
    date: item.validatedAt ?? new Date().toISOString(),
    summary: item.excerpt,
  }
}

function toReply(res: AskResponse): Reply {
  const sources = res.sources.map(toSource)
  const feed: FeedDraft[] = []
  let newCard: Reply["newCard"]
  let newCardId: string | undefined
  for (const p of res.panel) {
    if (p.type === "proposal" && !newCard) {
      newCardId = p.knowledgeId
      newCard = {
        title: p.title,
        fields: [{ label: kindLabel(p.kind), value: p.content }],
        sources: [],
        status: "proposed",
        reason: p.reason ?? undefined,
        remote: true,
      } satisfies Omit<DraftCard, "id">
    } else if (p.type === "known") feed.push({ type: "known", key: p.item.id, card: toCompanyCard(p.item) })
    else if (p.type === "rule") feed.push({ type: "rule", key: "rule-margin", rule: p.rule })
    else if (p.type === "quote") feed.push({ type: "quote", key: `quote-${p.amount}-${p.cost}`, amount: p.amount, cost: p.cost, margin: p.margin, threshold: p.threshold, admissible: p.admissible })
    else if (p.type === "contradiction") {
      feed.push({ type: "contradiction", key: `contra-${p.sides[0].id}-${p.sides[1].id}`, topic: p.topic, sides: [toCompanyCard(p.sides[0]), toCompanyCard(p.sides[1])] })
    } else if (p.type === "handover") feed.push({ type: "handover", key: `handover-${p.tool.toLowerCase()}`, tool: p.tool })
    else if (p.type === "odoo") {
      feed.push({ type: "odoo", key: p.key, resource: p.resource, label: p.label, rows: p.rows, count: p.count, totals: p.totals, totalsComplete: p.totalsComplete })
    }
  }
  return { text: res.message, sources: sources.length ? sources : undefined, feed, newCard, newCardId }
}

function toLeaderReply({ message, sources, harnessVersion, missingData, actions }: LeaderAnswer): Reply {
  return { text: message, sources: sources.map(toSource), leaderDetails: { harnessVersion, missingData, actions } }
}

export async function askKulsan(input: { message: string; history: AskHistoryMessage[]; attachments: string[]; skill?: Skill["id"]; mode?: AskMode }): Promise<AskResult> {
  let res: Response
  try {
    res = await fetch("/api/kulsan/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, history: input.history.slice(-12) }),
    })
  } catch {
    return { kind: "error", message: CALM_ERROR }
  }
  const data = await res.json().catch(() => null)
  if (res.ok && data) {
    return { kind: "ok", reply: input.mode === "leader" ? toLeaderReply(data as LeaderAnswer) : toReply(data as AskResponse) }
  }
  // RM10: the local demo brain only steps in when no AI is wired here.
  if (res.status === 503 && (data?.code === "not_configured" || data?.code === "offline")) {
    return input.mode === "leader"
      ? { kind: "error", message: "The Leader assistant is unavailable on this environment." }
      : { kind: "demo" }
  }
  if (res.status === 401) return { kind: "error", message: "Your session has expired. Sign in again to keep chatting." }
  return { kind: "error", message: typeof data?.error === "string" ? data.error : CALM_ERROR }
}

async function call(url: string, init: RequestInit): Promise<string | null> {
  try {
    const res = await fetch(url, init)
    if (res.ok) return null
    const data = await res.json().catch(() => null)
    return typeof data?.error === "string" ? data.error : "Something went wrong. Try again in a moment."
  } catch {
    return "Something went wrong. Try again in a moment."
  }
}

/** Each returns null on success, or a message to show. */
export const knowledgeApi = {
  validate: (id: string) => call(`/api/kulsan/knowledge/${id}/validate`, { method: "POST" }),
  edit: (id: string, patch: { title: string; content: string }) =>
    call(`/api/kulsan/knowledge/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }),
  remove: (id: string, keepalive = false) => call(`/api/kulsan/knowledge/${id}`, { method: "DELETE", keepalive }),
}
