// Server only: saved My Kulsan conversations and projects. Every query is scoped to the session's user and company.
import { and, asc, desc, eq, exists, ilike, inArray, or } from "drizzle-orm"
import { db } from "@/db"
import { companies, knowledgeItems, kulsanConversationMessages, kulsanConversations, kulsanProjects } from "@/db/schema"
import { agentForTool, getAgent } from "./agents"
import type { KulsanContext } from "./knowledge"
import type { AskResponse, ChatContextInfo, ConversationDetail, ConversationSummary, ProjectSummary, StoredAnswer, StoredMessage } from "./types"

export class ConversationError extends Error {
  constructor(public status: 404, message: string) {
    super(message)
  }
}

const mine = (ctx: KulsanContext) => and(eq(kulsanConversations.companyId, ctx.companyId), eq(kulsanConversations.userId, ctx.userId))
const myProjects = (ctx: KulsanContext) => and(eq(kulsanProjects.companyId, ctx.companyId), eq(kulsanProjects.ownerId, ctx.userId))

const toSummary = (r: { id: string; title: string; projectId: string | null; updatedAt: Date }): ConversationSummary => ({
  id: r.id,
  title: r.title,
  projectId: r.projectId,
  updatedAt: r.updatedAt.toISOString(),
})

export function titleFrom(message: string) {
  const text = message.replace(/\s+/g, " ").trim()
  if (!text) return "New conversation"
  return text.length > 60 ? `${text.slice(0, 57)}...` : text
}

/** Only agents whose tools were really called (plus Executive in leader mode) are listed. */
export function agentsUsed(answer: AskResponse, opts: { mode: "employee" | "leader" }): string[] {
  const names = new Set<string>()
  if (opts.mode === "leader") names.add(getAgent("executive")?.name ?? "Executive")
  for (const tool of answer.toolsUsed ?? []) {
    const agent = agentForTool(tool)
    if (agent) names.add(agent.name)
  }
  return [...names]
}

export async function listConversations(ctx: KulsanContext, search?: string): Promise<ConversationSummary[]> {
  const q = search?.trim()
  const pattern = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null
  const rows = await db
    .select({ id: kulsanConversations.id, title: kulsanConversations.title, projectId: kulsanConversations.projectId, updatedAt: kulsanConversations.updatedAt })
    .from(kulsanConversations)
    .where(
      pattern
        ? and(
            mine(ctx),
            or(
              ilike(kulsanConversations.title, pattern),
              exists(
                db
                  .select({ id: kulsanConversationMessages.id })
                  .from(kulsanConversationMessages)
                  .where(and(eq(kulsanConversationMessages.conversationId, kulsanConversations.id), ilike(kulsanConversationMessages.content, pattern))),
              ),
            ),
          )
        : mine(ctx),
    )
    .orderBy(desc(kulsanConversations.updatedAt))
    .limit(200)
  return rows.map(toSummary)
}

export async function getConversation(ctx: KulsanContext, id: string): Promise<ConversationDetail> {
  const [conv] = await db.select().from(kulsanConversations).where(and(eq(kulsanConversations.id, id), mine(ctx))).limit(1)
  if (!conv) throw new ConversationError(404, "Conversation not found.")
  const rows = await db.select().from(kulsanConversationMessages).where(eq(kulsanConversationMessages.conversationId, id)).orderBy(asc(kulsanConversationMessages.createdAt))
  const messages: StoredMessage[] = rows.map((r) => ({ id: r.id, role: r.role === "user" ? "user" : "assistant", content: r.content, cards: (r.cards as StoredAnswer | null) ?? null }))
  const proposalIds = messages.flatMap((m) => m.cards?.panel.flatMap((p) => (p.type === "proposal" ? [p.knowledgeId] : [])) ?? [])
  const proposalStatus: ConversationDetail["proposalStatus"] = {}
  if (proposalIds.length > 0) {
    const items = await db
      .select({ id: knowledgeItems.id, status: knowledgeItems.status })
      .from(knowledgeItems)
      .where(and(inArray(knowledgeItems.id, proposalIds), eq(knowledgeItems.companyId, ctx.companyId)))
    for (const i of items) proposalStatus[i.id] = i.status
  }
  return { conversation: toSummary(conv), messages, proposalStatus }
}

/** Saves one exchange; creates the conversation (titled from the first message) when none is given. */
export async function saveExchange(ctx: KulsanContext, input: { conversationId?: string; userText: string; answer: AskResponse; agents: string[] }): Promise<string> {
  let id = input.conversationId
  if (id) {
    const [conv] = await db.select({ id: kulsanConversations.id }).from(kulsanConversations).where(and(eq(kulsanConversations.id, id), mine(ctx))).limit(1)
    if (!conv) throw new ConversationError(404, "Conversation not found.")
  } else {
    const [created] = await db.insert(kulsanConversations).values({ companyId: ctx.companyId, userId: ctx.userId, title: titleFrom(input.userText) }).returning({ id: kulsanConversations.id })
    id = created.id
  }
  const stored: StoredAnswer = {
    sources: input.answer.sources,
    panel: input.answer.panel,
    missingData: input.answer.missingData,
    actions: input.answer.actions,
    harnessVersion: input.answer.harnessVersion,
    agents: input.agents,
    trace: input.answer.trace,
    docs: input.answer.docs,
  }
  const now = new Date()
  await db.insert(kulsanConversationMessages).values([
    { conversationId: id, role: "user", content: input.userText, createdAt: now },
    { conversationId: id, role: "assistant", content: input.answer.message, cards: stored, createdAt: new Date(now.getTime() + 1) },
  ])
  await db.update(kulsanConversations).set({ updatedAt: now }).where(eq(kulsanConversations.id, id))
  return id
}

export async function updateConversation(ctx: KulsanContext, id: string, patch: { title?: string; projectId?: string | null }) {
  if (patch.projectId) await assertProject(ctx, patch.projectId)
  const set: Partial<typeof kulsanConversations.$inferInsert> = {}
  if (patch.title !== undefined) set.title = patch.title
  if (patch.projectId !== undefined) set.projectId = patch.projectId
  const rows = await db.update(kulsanConversations).set(set).where(and(eq(kulsanConversations.id, id), mine(ctx))).returning({ id: kulsanConversations.id })
  if (rows.length === 0) throw new ConversationError(404, "Conversation not found.")
}

export async function deleteConversation(ctx: KulsanContext, id: string) {
  const rows = await db.delete(kulsanConversations).where(and(eq(kulsanConversations.id, id), mine(ctx))).returning({ id: kulsanConversations.id })
  if (rows.length === 0) throw new ConversationError(404, "Conversation not found.")
}

async function assertProject(ctx: KulsanContext, projectId: string) {
  const [p] = await db.select({ id: kulsanProjects.id }).from(kulsanProjects).where(and(eq(kulsanProjects.id, projectId), myProjects(ctx))).limit(1)
  if (!p) throw new ConversationError(404, "Project not found.")
}

export async function listProjects(ctx: KulsanContext): Promise<ProjectSummary[]> {
  return db
    .select({ id: kulsanProjects.id, name: kulsanProjects.name, description: kulsanProjects.description })
    .from(kulsanProjects)
    .where(myProjects(ctx))
    .orderBy(asc(kulsanProjects.name))
}

export async function createProject(ctx: KulsanContext, input: { name: string; description?: string | null }): Promise<ProjectSummary> {
  const [row] = await db
    .insert(kulsanProjects)
    .values({ companyId: ctx.companyId, ownerId: ctx.userId, name: input.name, description: input.description ?? null })
    .returning({ id: kulsanProjects.id, name: kulsanProjects.name, description: kulsanProjects.description })
  return row
}

export async function updateProject(ctx: KulsanContext, id: string, patch: { name?: string; description?: string | null }) {
  const rows = await db.update(kulsanProjects).set(patch).where(and(eq(kulsanProjects.id, id), myProjects(ctx))).returning({ id: kulsanProjects.id })
  if (rows.length === 0) throw new ConversationError(404, "Project not found.")
}

/** Its conversations are kept and move back to the ungrouped list. */
export async function deleteProject(ctx: KulsanContext, id: string) {
  await assertProject(ctx, id)
  await db.update(kulsanConversations).set({ projectId: null }).where(and(eq(kulsanConversations.projectId, id), mine(ctx)))
  await db.delete(kulsanProjects).where(and(eq(kulsanProjects.id, id), myProjects(ctx)))
}

export async function chatContextInfo(ctx: KulsanContext): Promise<ChatContextInfo> {
  const [company] = await db.select({ name: companies.name }).from(companies).where(eq(companies.id, ctx.companyId)).limit(1)
  return { userName: ctx.userName, companyName: company?.name ?? "Your company", role: ctx.access.role }
}

