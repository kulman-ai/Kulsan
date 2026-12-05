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
}

export type AskPanelItem =
  | { type: "proposal"; knowledgeId: string; title: string; content: string; kind: string; reason: string | null }
  | { type: "known"; item: KnownItem }
  | { type: "rule"; key: string; version: number }
  | { type: "quote"; amount: number; cost: number; margin: number; threshold: number; admissible: boolean }
  | { type: "contradiction"; topic: string; sides: [KnownItem, KnownItem] }
  | { type: "handover"; tool: string }

export interface AskResponse {
  message: string
  sources: AskSource[]
  panel: AskPanelItem[]
  harnessVersion: string
}

export interface AskHistoryMessage {
  role: "user" | "assistant"
  text: string
}
