import type { AskHistoryMessage, AskResponse, AskSource, ChatContextInfo, ConversationDetail, ConversationSummary, ProjectSummary, ReaderDoc, StoredAnswer } from "@/lib/kulsan/types"
import type { Reply } from "./mock-brain"
import type { DraftCard, Skill, Source } from "./types"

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
  | { kind: "ok"; reply: Reply; agents: string[]; docs: ReaderDoc[]; conversationId?: string }
  | { kind: "demo" }
  | { kind: "error"; message: string }

const CALM_ERROR = "I could not reach My Kulsan just now. Your message is safe: try again in a moment."

function toSource(source: AskSource): Source {
  const kind = source.kind === "rule" ? "rule" : source.kind === "odoo" ? "odoo" : "knowledge"
  return {
    id: source.n,
    docId: source.id,
    title: source.title,
    author: source.author,
    kind,
    date: source.date,
    label: kind === "odoo" ? "Odoo" : kindLabel(source.kind),
  }
}

export function toReply(res: StoredAnswer & { message: string }): Reply {
  const sources = res.sources.map(toSource)
  let newCard: Reply["newCard"]
  let newCardId: string | undefined
  let handover: string | undefined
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
    } else if (p.type === "handover") handover = p.tool
  }
  const diagnostic = res.missingData && res.actions
    ? { missingData: res.missingData, actions: res.actions }
    : undefined
  return { text: res.message, sources: sources.length ? sources : undefined, newCard, newCardId, diagnostic, trace: res.trace, docs: res.docs, handover, charts: res.charts?.length ? res.charts : undefined }
}

export async function askKulsan(input: { message: string; history: AskHistoryMessage[]; attachments: string[]; skill?: Skill["id"]; conversationId?: string }): Promise<AskResult> {
  let res: Response
  try {
    res = await fetch("/api/kulsan/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, mode: "auto", history: input.history.slice(-12) }),
    })
  } catch {
    return { kind: "error", message: CALM_ERROR }
  }
  const data = await res.json().catch(() => null)
  if (res.ok && data) {
    const answer = data as AskResponse
    return { kind: "ok", reply: toReply(answer), agents: answer.agents ?? [], docs: answer.docs, conversationId: answer.conversationId }
  }
  if (data?.code === "conversation_missing") return { kind: "error", message: "This conversation was deleted. Start a new one." }
  // RM10: the local demo brain only steps in when no AI is wired here.
  if (res.status === 503 && (data?.code === "not_configured" || data?.code === "offline")) {
    return { kind: "demo" }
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

/** Rebuilds the reply of a saved assistant message. */
export const replyFromStored = (text: string, stored: StoredAnswer) => toReply({ message: text, ...stored })

async function json<T>(url: string, init?: RequestInit): Promise<{ data: T | null; error: string | null }> {
  try {
    const res = await fetch(url, init)
    const data = await res.json().catch(() => null)
    if (res.ok) return { data: data as T, error: null }
    return { data: null, error: typeof data?.error === "string" ? data.error : "Something went wrong. Try again in a moment." }
  } catch {
    return { data: null, error: "Something went wrong. Try again in a moment." }
  }
}

const send = (method: string, body?: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })

export interface ConversationList {
  conversations: ConversationSummary[]
  projects: ProjectSummary[]
  me: ChatContextInfo
}

/** Each returns the data or an error message to show. */
export const conversationsApi = {
  list: (q?: string) => json<ConversationList>(`/api/kulsan/conversations${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  get: (id: string) => json<ConversationDetail>(`/api/kulsan/conversations/${id}`),
  update: (id: string, patch: { title?: string; projectId?: string | null }) => call(`/api/kulsan/conversations/${id}`, send("PATCH", patch)),
  remove: (id: string) => call(`/api/kulsan/conversations/${id}`, { method: "DELETE" }),
  createProject: (name: string) => json<{ project: ProjectSummary }>("/api/kulsan/projects", send("POST", { name })),
  renameProject: (id: string, name: string) => call(`/api/kulsan/projects/${id}`, send("PATCH", { name })),
  removeProject: (id: string) => call(`/api/kulsan/projects/${id}`, { method: "DELETE" }),
}
