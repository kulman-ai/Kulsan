// Server only: per-company agent switches and the status of each agent for the signed-in member.
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { companyAgentSettings } from "@/db/schema"
import { loadOdooSession } from "@/lib/connectors/odoo-store"
import { logAccessChange } from "./access"
import { AGENTS, getAgent, type AgentId, type AgentStatus } from "./agents"
import type { KulsanContext } from "./knowledge"
import { can } from "./permissions"

export class AgentSettingsError extends Error {
  constructor(public status: 403 | 404, message: string) {
    super(message)
  }
}

export interface AgentView {
  id: AgentId
  name: string
  specialty: string
  description: string
  skills: readonly string[]
  tools: readonly string[]
  permission: string
  enabled: boolean
  status: AgentStatus
  statusReason: string | null
}

export async function enabledAgentIds(companyId: string): Promise<Set<AgentId>> {
  const rows = await db.select({ agentId: companyAgentSettings.agentId, enabled: companyAgentSettings.enabled }).from(companyAgentSettings).where(eq(companyAgentSettings.companyId, companyId))
  const off = new Set(rows.filter((r) => !r.enabled).map((r) => r.agentId))
  return new Set(AGENTS.filter((a) => !off.has(a.id)).map((a) => a.id))
}

export async function listAgents(ctx: KulsanContext): Promise<AgentView[]> {
  const [enabledIds, odoo] = await Promise.all([enabledAgentIds(ctx.companyId), loadOdooSession(ctx.userId).catch(() => null)])
  return AGENTS.map((a) => {
    const enabled = enabledIds.has(a.id)
    let status: AgentStatus = "active"
    let statusReason: string | null = null
    if (!can(ctx, a.permission)) {
      status = "no_access"
      statusReason = "Your role does not include this agent."
    } else if (!enabled) {
      status = "disabled"
      statusReason = "A company admin turned this agent off."
    } else if (a.id === "sales_finance" && !odoo) {
      status = "unavailable"
      statusReason = "Odoo is not connected. Connect it in Connectors."
    }
    return { id: a.id, name: a.name, specialty: a.specialty, description: a.description, skills: a.skills, tools: a.tools, permission: a.permission, enabled, status, statusReason }
  })
}

export async function setAgentEnabled(ctx: KulsanContext, id: string, enabled: boolean) {
  if (!can(ctx, "agents.configure")) throw new AgentSettingsError(403, "Only a company admin can turn agents on or off.")
  const agent = getAgent(id)
  if (!agent) throw new AgentSettingsError(404, "This agent does not exist.")
  const now = new Date()
  await db
    .insert(companyAgentSettings)
    .values({ companyId: ctx.companyId, agentId: agent.id, enabled, updatedBy: ctx.userId, updatedAt: now })
    .onConflictDoUpdate({
      target: [companyAgentSettings.companyId, companyAgentSettings.agentId],
      set: { enabled, updatedBy: ctx.userId, updatedAt: now },
    })
  await logAccessChange({
    actorId: ctx.userId,
    companyId: ctx.companyId,
    category: "kulsan.agent",
    message: `${agent.name} agent ${enabled ? "enabled" : "disabled"}`,
    resourceId: agent.id,
    details: { agentId: agent.id, enabled },
  })
  return { id: agent.id, enabled }
}
