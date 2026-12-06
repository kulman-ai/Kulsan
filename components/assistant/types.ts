import type { LucideIcon } from "lucide-react"
import type { LeaderAnswer, OdooCardRow, OdooCardTotal, RuleSnapshot } from "@/lib/kulsan/types"

export type DiagnosticDetails = Pick<LeaderAnswer, "missingData" | "actions">

export interface Source {
  id: number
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
  id: "document-tool" | "share-method" | "check-quote" | "ask-memory"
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
  /** Feed items this answer surfaced in the panel. */
  feedIds?: string[]
  /** Capabilities that took part in this answer. */
  agents?: string[]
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

/** A validated card written by a colleague (demo seed until the real company memory is wired). */
export interface CompanyCard {
  id: string
  title: string
  author: string
  team: string
  /** ISO date of validation. */
  date: string
  summary: string
}

interface FeedBase {
  id: string
  /** Dedupe key: the same item is never added twice in a conversation. */
  key: string
  createdAt: number
}

export type FeedDraft =
  | { type: "known"; key: string; card: CompanyCard }
  | { type: "rule"; key: string; rule?: RuleSnapshot }
  | { type: "quote"; key: string; amount: number; cost: number; margin: number; threshold: number; admissible: boolean }
  | { type: "contradiction"; key: string; topic: string; sides: [CompanyCard, CompanyCard]; flagged?: boolean }
  | { type: "handover"; key: string; tool: string; backup?: string }
  | { type: "odoo"; key: string; resource: string; label: string; rows: OdooCardRow[]; count: number; totals: OdooCardTotal[]; totalsComplete: boolean }

export type FeedItem = FeedDraft & FeedBase
