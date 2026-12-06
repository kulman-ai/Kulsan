// Shape of POST /api/kulsan/ask and GET /api/kulsan/knowledge, shared by server and client.

export interface AskSource {
  n: number
  id: string
  title: string
  author: string
  kind: string
  sourceRef: string | null
  date: string | null
}

export interface KnownItem {
  id: string
  title: string
  excerpt: string
  kind: string
  author: string
  team: string | null
  sourceRef: string | null
  validatedAt: string | null
  /** Full text; `excerpt` is the shortened version sent to the model. */
  content?: string
  category?: string
  visibility?: string
  version?: number
  archived?: boolean
}

/** Items shown under the assistant message that produced them. */
export type AskPanelItem =
  | { type: "proposal"; knowledgeId: string; title: string; content: string; kind: string; reason: string | null }
  | { type: "handover"; tool: string }

/** Active harness rule as the document reader shows it. */
export interface RuleDoc {
  label: string
  value: number
  unit: string
  version: number
  approvedBy: string | null
  approvedAt: string | null
  proposedBy: string | null
  justification: string
  previous: { value: number; version: number } | null
}

export interface OdooRecordRef {
  resource: "customers" | "quotes" | "invoices" | "products"
  recordId: number
}

/** A document an agent really read, kept so the reader can reopen it. `id` is shared with trace refs and sources. */
export type ReaderDoc =
  | { type: "knowledge"; id: string; item: KnownItem }
  | { type: "rule"; id: string; rule: RuleDoc }
  | { type: "sheet"; id: string; title: string; subtitle: string | null; fields: { label: string; value: string }[]; odoo?: OdooRecordRef }
  | { type: "contradiction"; id: string; topic: string; sides: [KnownItem, KnownItem] }

export interface TraceRef {
  /** Id of a ReaderDoc. */
  id: string
  kind: ReaderDoc["type"]
  label: string
  /** Set when the document was removed or the reader may no longer see it. */
  unavailable?: boolean
}

/** One real tool call of the agent loop. */
export interface TraceStep {
  agentId: string
  agent: string
  tool: string
  /** Short human summary of the input. */
  input: string
  /** Short human summary of the result. */
  result: string
  refs: TraceRef[]
  durationMs: number
  failed?: boolean
}

/** A chart drawn by the createChart tool: aggregated numbers only. */
export interface ChartSpec {
  type: "bar" | "line" | "pie"
  title: string
  xLabel?: string
  yLabel?: string
  unit?: string
  data: { label: string; value: number }[]
}

export interface AskResponse {
  message: string
  charts?: ChartSpec[]
  sources: AskSource[]
  panel: AskPanelItem[]
  missingData?: string[]
  actions?: string[]
  harnessVersion: string
  trace: TraceStep[]
  docs: ReaderDoc[]
  /** Capabilities that took part in this answer. */
  agents?: string[]
  /** Saved conversation this exchange belongs to. */
  conversationId?: string
  /** Server only: names of the tools called, used to name the agents that took part. */
  toolsUsed?: string[]
}

export interface AskHistoryMessage {
  role: "user" | "assistant"
  text: string
}

export type AskMode = "employee" | "leader"

/** Shape of POST /api/kulsan/ask in leader mode. */
export interface LeaderAnswer {
  message: string
  sources: AskSource[]
  missingData: string[]
  actions: string[]
  harnessVersion: string
  trace: TraceStep[]
  docs: ReaderDoc[]
  charts?: ChartSpec[]
}

export interface ConversationSummary {
  id: string
  title: string
  projectId: string | null
  updatedAt: string
}

export interface ProjectSummary {
  id: string
  name: string
  description: string | null
}

/** All that is saved of a document: a reference. Content is re-read, with permission checks, on every load. */
export interface StoredDocRef {
  kind: ReaderDoc["type"]
  id: string
  odoo?: OdooRecordRef
  /** Contradictions only; shown when both cards are still readable. */
  topic?: string
}

/** What is written in the database for an assistant message. */
export type SavedAnswer = Omit<StoredAnswer, "docs" | "trace"> & { docs?: StoredDocRef[]; trace?: TraceStep[] }

/** What an assistant message keeps besides its text, to rebuild the side panel on reload. */
export interface StoredAnswer {
  sources: AskSource[]
  panel: AskPanelItem[]
  missingData?: string[]
  actions?: string[]
  harnessVersion: string
  agents?: string[]
  trace?: TraceStep[]
  docs?: ReaderDoc[]
  charts?: ChartSpec[]
}

export interface StoredMessage {
  id: string
  role: "user" | "assistant"
  content: string
  cards: StoredAnswer | null
}

export interface ConversationDetail {
  conversation: ConversationSummary
  messages: StoredMessage[]
  /** Current state of each proposal card; a missing id means the card was deleted. */
  proposalStatus: Record<string, "proposed" | "validated">
}

export interface ChatContextInfo {
  userName: string
  companyName: string
  role: string
}
