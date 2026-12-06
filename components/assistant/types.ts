import type { LucideIcon } from "lucide-react"
import type { ChartSpec, LeaderAnswer, TraceStep } from "@/lib/kulsan/types"

export type DiagnosticDetails = Pick<LeaderAnswer, "missingData" | "actions">

export interface Source {
  id: number
  /** Id of the reader document this source opens. */
  docId?: string
  title: string
  author: string
  kind: "knowledge" | "rule" | "file" | "odoo"
  date?: string | null
  label?: string
}

export interface Attachment {
  id: string
  name: string
  size: number
  type: string
  /** Object URL, only for images (revoked when the page unmounts). */
  previewUrl?: string
}

export interface Skill {
  id: "document-tool" | "share-method" | "ask-memory"
  name: string
  description: string
  icon: LucideIcon
  placeholder: string
}

export interface Message {
  id: string
  role: "user" | "assistant"
  text: string
  shown: number
  sources?: Source[]
  followUp?: boolean
  diagnostic?: DiagnosticDetails
  attachments?: Attachment[]
  skill?: Skill["id"]
  /** Card this answer created or completed, so the chat can point to it. */
  cardId?: string
  /** What the agents really did for this answer, from the server. */
  trace?: TraceStep[]
  /** Documents of an answer without a trace (local demo), listed as chips. */
  docIds?: string[]
  /** Tool only its author knows how to run, flagged under the answer. */
  handover?: string
  /** Capabilities that took part in this answer. */
  agents?: string[]
  charts?: ChartSpec[]
  /** Calm error shown inline; never sent back as history. */
  error?: boolean
}

export interface CardField {
  label: string
  value: string
}

/** RM1: a card only becomes "shared" after the author clicks Validate in the panel. */
export type CardStatus = "proposed" | "shared"

export interface DraftCard {
  id: string
  title: string
  fields: CardField[]
  sources: Source[]
  status: CardStatus
  /** Why My Kulsan proposed it, shown on the card. */
  reason?: string
  /** Epoch ms, set by the page when the card is created. */
  createdAt?: number
  /** Stored in the company memory as a proposed item (id = knowledge id); local demo cards are not. */
  remote?: boolean
}
