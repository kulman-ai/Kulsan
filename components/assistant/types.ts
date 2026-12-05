import type { LucideIcon } from "lucide-react"

export interface Source {
  id: number
  title: string
  author: string
  kind: "knowledge" | "rule" | "file"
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
  attachments?: Attachment[]
  skill?: Skill["id"]
}

export interface CardField {
  label: string
  value: string
}

export type CardStatus = "drafting" | "ready" | "shared"

export interface DraftCard {
  id: string
  title: string
  fields: CardField[]
  sources: Source[]
  status: CardStatus
  /** Field the assistant is still waiting for, shown as a placeholder. */
  awaiting?: string
}
