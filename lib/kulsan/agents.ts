// Pure module (no db import): registry of KULSAN agents, each one backed by tools that already exist in agent.ts.
import type { Permission } from "./permissions"

export const AGENT_IDS = ["knowledge", "research", "business_rules", "quote", "sales_finance", "executive"] as const
export type AgentId = (typeof AGENT_IDS)[number]

export type AgentStatus = "active" | "disabled" | "unavailable" | "no_access"

export interface AgentDefinition {
  id: AgentId
  name: string
  specialty: string
  description: string
  /** Names of the model tools this agent owns. Agents without tools gate a mode instead (executive). */
  tools: readonly string[]
  skills: readonly string[]
  permission: Permission
}

export const AGENTS: readonly AgentDefinition[] = [
  {
    id: "knowledge",
    name: "Knowledge",
    specialty: "Collective intelligence",
    description: "Turns methods, tools and workarounds from a conversation into knowledge cards that only the author can share.",
    tools: ["proposeCard", "flagContradiction"],
    skills: ["Propose a knowledge card", "Flag a contradiction between two cards"],
    permission: "brain.propose",
  },
  {
    id: "research",
    name: "Research",
    specialty: "Collective intelligence",
    description: "Searches the validated company memory and cites the cards it used.",
    tools: ["retrieveKnowledge", "listCompanyKnowledge"],
    skills: ["Search the company memory", "List the whole validated memory"],
    permission: "brain.view",
  },
  {
    id: "business_rules",
    name: "Business Rules",
    specialty: "Odoo finance policy",
    description: "Reads the company’s minimum, target and maximum gross margin in Odoo.",
    tools: ["getFinancePolicy"],
    skills: ["Read the Odoo margin policy"],
    permission: "harness.view",
  },
  {
    id: "quote",
    name: "Quote",
    specialty: "Finance",
    description: "Checks margins on Odoo quotes and sales orders against the company limits in Odoo.",
    tools: ["evaluateQuote"],
    skills: ["Compute a gross margin", "Give an admissibility verdict"],
    permission: "quotes.view",
  },
  {
    id: "sales_finance",
    name: "Sales & Finance",
    specialty: "Commercial and finance",
    description: "Reads customers, quotes, invoices and products from the user's Odoo account.",
    tools: ["searchOdoo", "createChart"],
    skills: ["Search customers", "Search quotes and invoices", "Total amounts due", "Search products", "Draw charts"],
    permission: "agents.use",
  },
  {
    id: "executive",
    name: "Executive",
    specialty: "Direction",
    description: "Strategic diagnosis across the company memory: capacity, risks, know-how held by one person.",
    tools: [],
    skills: ["Company-wide diagnosis", "Missing data and next actions"],
    permission: "strategy.use",
  },
]

export function getAgent(id: string) {
  return AGENTS.find((a) => a.id === id)
}

export function isAgentId(value: string): value is AgentId {
  return (AGENT_IDS as readonly string[]).includes(value)
}

export function agentForTool(tool: string) {
  return AGENTS.find((a) => a.tools.includes(tool))
}

export const STATUS_LABELS: Record<AgentStatus, string> = {
  active: "Active",
  disabled: "Disabled by admin",
  unavailable: "Unavailable",
  no_access: "No access",
}
