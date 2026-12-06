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
  category?: string
  visibility?: string
  version?: number
  archived?: boolean
}

export type AskPanelItem =
  | { type: "proposal"; knowledgeId: string; title: string; content: string; kind: string; reason: string | null }
  | { type: "known"; item: KnownItem }
  | { type: "rule"; key: string; version: number; rule: RuleSnapshot }
  | { type: "quote"; amount: number; cost: number; margin: number; threshold: number; admissible: boolean }
  | { type: "contradiction"; topic: string; sides: [KnownItem, KnownItem] }
  | { type: "handover"; tool: string }
  | { type: "odoo"; key: string; resource: string; label: string; rows: OdooCardRow[]; count: number; totals: OdooCardTotal[]; totalsComplete: boolean }

/** Active harness rule as shown on the panel card. */
export interface RuleSnapshot {
  label: string
  value: number
  version: number
  approvedBy: string | null
  approvedAt: string | null
  previous: { value: number; version: number } | null
}

/** Read-only row of the "From your Odoo" card: already reduced to what the card shows. */
export interface OdooCardRow {
  name: string
  /** Partner for quotes and invoices, city or reference otherwise. */
  detail: string | null
  amount: number | null
  status: string | null
}

export interface OdooCardTotal {
  label: string
  amount: number
  currency: string | null
}

export interface AskResponse {
  message: string
  sources: AskSource[]
  panel: AskPanelItem[]
  missingData?: string[]
  actions?: string[]
  harnessVersion: string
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

/** What an assistant message keeps besides its text, to rebuild the side panel on reload. */
export interface StoredAnswer {
  sources: AskSource[]
  panel: AskPanelItem[]
  missingData?: string[]
  actions?: string[]
  harnessVersion: string
  agents?: string[]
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
