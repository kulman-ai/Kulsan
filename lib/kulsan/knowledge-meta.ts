// Pure module: categories and visibility of company memory cards, shared by server and client.

export const KNOWLEDGE_CATEGORIES = ["general", "sales", "finance", "operations", "hr", "documents", "management"] as const
export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number]

export const CATEGORY_LABELS: Record<KnowledgeCategory, string> = {
  general: "General",
  sales: "Sales",
  finance: "Finance",
  operations: "Operations",
  hr: "Human resources",
  documents: "Documents",
  management: "Management",
}

export const KNOWLEDGE_VISIBILITIES = ["company", "department", "private"] as const
export type KnowledgeVisibility = (typeof KNOWLEDGE_VISIBILITIES)[number]

export const VISIBILITY_LABELS: Record<KnowledgeVisibility, string> = {
  company: "Whole company",
  department: "My department",
  private: "Only me",
}

export interface KnowledgeVersionView {
  version: number
  title: string
  content: string
  category: string
  editedBy: string
  createdAt: string
  current: boolean
}

export interface ContributionView {
  id: string
  title: string
  kind: string
  category: string
  visibility: string
  version: number
  status: "proposed" | "validated" | "archived"
  createdAt: string
  validatedAt: string | null
}

const LOCAL_DOCUMENT = /^(\/demo-docs\/|\/api\/kulsan\/documents\/)([a-z0-9][a-z0-9-]*\.(pdf|xlsx))(?:#(\S*))?$/

/** A same-origin demo document (public file or authenticated route), or null for any other sourceRef. */
export function parseLocalDocument(sourceRef: string | null | undefined): { url: string; type: "pdf" | "xlsx"; fragment: string } | null {
  const match = sourceRef ? LOCAL_DOCUMENT.exec(sourceRef) : null
  if (!match) return null
  return { url: match[1] + match[2], type: match[3] as "pdf" | "xlsx", fragment: match[4] ?? "" }
}
