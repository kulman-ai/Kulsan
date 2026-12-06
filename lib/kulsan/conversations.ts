// Server only: saved My Kulsan conversations and projects. Every query is scoped to the session's user and company.
import { and, asc, desc, eq, exists, ilike, inArray, or } from "drizzle-orm"
import { db } from "@/db"
import { companies, knowledgeItems, kulsanConversationMessages, kulsanConversations, kulsanProjects } from "@/db/schema"
import { z } from "zod"
import { ODOO_RESOURCES, readOdooFinancePolicy, readOdooQuoteMargins, readOdooRecords, type OdooResource } from "@/lib/connectors/odoo"
import { loadOdooSession } from "@/lib/connectors/odoo-store"
import { agentForTool, getAgent } from "./agents"
import { odooPolicyDoc, odooSheetDoc, READER_CONTENT_MAX } from "./agent"
import { getRuleVersion } from "./harness"
import { can } from "./permissions"
import { getVisibleItems, type KulsanContext, type RetrievedItem } from "./knowledge"
import { RULE_KEYS, type RuleKey } from "./rules"
import type { AskResponse, AskSource, ChatContextInfo, ConversationDetail, ConversationSummary, OdooRecordRef, ProjectSummary, ReaderDoc, SavedAnswer, StoredAnswer, StoredDocRef, StoredMessage, TraceRef, TraceStep } from "./types"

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

// ─── Saved documents: references only, rebuilt with permission checks on load ───

const UNAVAILABLE = "No longer available"
const uuidSchema = z.string().uuid()
const DOC_KINDS: readonly string[] = ["knowledge", "rule", "sheet", "contradiction"]
const ODOO_CHUNK = 20

/** What the database may hold: new references, or old messages that still carry full docs (only kind and id are trusted). */
type RawCards = Omit<StoredAnswer, "docs" | "trace"> & { docs?: unknown; trace?: unknown }
interface Ref {
  id: string
  kind: ReaderDoc["type"]
  odoo?: OdooRecordRef
  topic?: string
}
interface Resolved {
  docs: Map<string, ReaderDoc>
  items: Map<string, RetrievedItem>
  odooOk: boolean
}

const isKnowledgeSource = (s: AskSource) => s.kind !== "rule" && s.kind !== "odoo"

function toDocRef(d: ReaderDoc): StoredDocRef {
  switch (d.type) {
    case "sheet":
      return { kind: "sheet", id: d.id, ...(d.odoo && { odoo: d.odoo }) }
    case "contradiction":
      return { kind: "contradiction", id: d.id, topic: d.topic }
    default:
      return { kind: d.type, id: d.id }
  }
}

const isKind = (v: unknown): v is ReaderDoc["type"] => typeof v === "string" && DOC_KINDS.includes(v)

function readDocRefs(raw: unknown): Ref[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((o): Ref[] => {
    if (typeof o !== "object" || o === null || typeof o.id !== "string") return []
    const isNew = "kind" in o
    const kind = isNew ? o.kind : (o as { type?: unknown }).type
    if (!isKind(kind)) return []
    const ref: Ref = { id: o.id, kind }
    if (!isNew) return [ref]
    const odoo = (o as { odoo?: { resource?: unknown; recordId?: unknown } }).odoo
    if (odoo && typeof odoo.resource === "string" && odoo.resource in ODOO_RESOURCES && Number.isInteger(odoo.recordId) && (odoo.recordId as number) > 0) {
      ref.odoo = { resource: odoo.resource as OdooRecordRef["resource"], recordId: odoo.recordId as number }
    }
    const topic = (o as { topic?: unknown }).topic
    if (typeof topic === "string") ref.topic = topic.slice(0, 200)
    return [ref]
  })
}

function readTraceRefs(raw: unknown): Ref[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((step) => (typeof step === "object" && step !== null ? readDocRefs((step as { refs?: unknown }).refs).map(({ id, kind }) => ({ id, kind })) : []))
}

const sideIds = (id: string) => id.split(":").slice(1)

async function resolveReferences(ctx: KulsanContext, saved: (RawCards | null)[]): Promise<Resolved> {
  const refs = new Map<string, Ref>()
  const sources: AskSource[] = []
  for (const c of saved) {
    if (!c) continue
    for (const r of [...readDocRefs(c.docs), ...readTraceRefs(c.trace)]) if (!refs.has(r.id)) refs.set(r.id, r)
    if (Array.isArray(c.sources)) sources.push(...c.sources)
  }

  const cardIds = new Set<string>()
  for (const r of refs.values()) {
    if (r.kind === "knowledge") cardIds.add(r.id)
    if (r.kind === "contradiction") sideIds(r.id).forEach((id) => cardIds.add(id))
  }
  for (const s of sources) if (isKnowledgeSource(s) && typeof s.id === "string") cardIds.add(s.id)
  const items = await getVisibleItems(ctx, [...cardIds].filter((id) => uuidSchema.safeParse(id).success))

  const docs = new Map<string, ReaderDoc>()
  const readerItem = (id: string) => {
    const item = items.get(id)
    return item && { ...item, content: item.content.slice(0, READER_CONTENT_MAX) }
  }
  const odooRefs: (Ref & { odoo: OdooRecordRef })[] = []
  const work: Promise<void>[] = []
  const policyRefs = new Set<string>()
  const marginRefs: (Ref & { odoo: OdooRecordRef })[] = []

  for (const r of refs.values()) {
    if (r.kind === "knowledge") {
      const item = readerItem(r.id)
      if (item) docs.set(r.id, { type: "knowledge", id: r.id, item })
    } else if (r.kind === "contradiction") {
      const [a, b] = sideIds(r.id).map(readerItem)
      if (a && b) docs.set(r.id, { type: "contradiction", id: r.id, topic: r.topic || "The two cards disagree", sides: [a, b] })
    } else if (r.kind === "rule") {
      const m = /^rule:([a-z_]+):v(\d+)$/.exec(r.id)
      if (m && (RULE_KEYS as readonly string[]).includes(m[1])) {
        work.push(
          getRuleVersion(ctx, m[1] as RuleKey, Number(m[2])).then((rule) => {
            if (!rule) return
            const { label, value, unit, version, approvedBy, approvedAt, proposedBy, justification, previous } = rule
            docs.set(r.id, { type: "rule", id: r.id, rule: { label, value, unit, version, approvedBy, approvedAt, proposedBy, justification, previous } })
          }),
        )
      }
    } else if (r.id.startsWith("odoo:finance-policy:")) {
      if (can(ctx, "harness.view") || can(ctx, "quotes.view")) policyRefs.add(r.id)
    } else if (r.odoo && r.id.startsWith("odoo:")) {
      if (r.id.startsWith("odoo:quote-margin:") && r.odoo.resource === "quotes") {
        if (can(ctx, "quotes.view")) marginRefs.push({ ...r, odoo: r.odoo })
      }
      else odooRefs.push({ ...r, odoo: r.odoo })
    }
  }

  // Resolve Odoo references with the user’s currently authorized connection.
  let odooOk = false
  if (odooRefs.length || policyRefs.size || marginRefs.length || sources.some((s) => s.kind === "odoo")) {
    const session = await loadOdooSession(ctx.userId).catch(() => null)
    odooOk = session !== null
    if (session) {
      if (policyRefs.size || marginRefs.length) {
        work.push((async () => {
          const policy = await readOdooFinancePolicy(session)
          const doc = odooPolicyDoc(policy)
          if (policyRefs.has(doc.id)) docs.set(doc.id, doc)
          for (let i = 0; i < marginRefs.length; i += ODOO_CHUNK) {
            const chunk = marginRefs.slice(i, i + ODOO_CHUNK)
            const { rows } = await readOdooQuoteMargins(session, policy, {}, { ids: chunk.map((r) => r.odoo.recordId) })
            for (const { id, ...record } of rows) {
              const ref = chunk.find((r) => r.odoo.recordId === id)
              if (ref) docs.set(ref.id, odooSheetDoc(ref.id, "Quote margin", record, "Quote margin", ref.odoo))
            }
          }
        })().catch(() => undefined))
      }
      const byResource = new Map<OdooResource, (Ref & { odoo: OdooRecordRef })[]>()
      for (const r of odooRefs) byResource.set(r.odoo.resource, [...(byResource.get(r.odoo.resource) ?? []), r])
      for (const [resource, list] of byResource) {
        for (let i = 0; i < list.length; i += ODOO_CHUNK) {
          const chunk = list.slice(i, i + ODOO_CHUNK)
          work.push(
            readOdooRecords(session, resource, chunk.map((r) => r.odoo.recordId))
              .catch(() => new Map<number, Record<string, string | number | boolean | null>>())
              .then((rows) => {
                for (const r of chunk) {
                  const row = rows.get(r.odoo.recordId)
                  if (row) docs.set(r.id, odooSheetDoc(r.id, ODOO_RESOURCES[resource].label, row, `${ODOO_RESOURCES[resource].label} record`, r.odoo))
                }
              }),
          )
        }
      }
    }
  }
  await Promise.all(work)
  return { docs, items, odooOk }
}

function docLabel(d: ReaderDoc) {
  switch (d.type) {
    case "knowledge":
      return d.item.title
    case "rule":
      return `${d.rule.label} ${d.rule.value} ${d.rule.unit} (v${d.rule.version})`
    case "sheet":
      return d.title
    case "contradiction":
      return d.topic
  }
}

function rebuildAnswer(raw: RawCards | null, resolved: Resolved): StoredAnswer | null {
  if (!raw) return null
  const { docs: rawDocs, trace: rawTrace, ...rest } = raw
  const ids = new Set([...readDocRefs(rawDocs), ...readTraceRefs(rawTrace)].map((r) => r.id))
  const docs = [...ids].flatMap((id) => resolved.docs.get(id) ?? [])
  const refOf = (ref: TraceRef): TraceRef => {
    const doc = resolved.docs.get(ref.id)
    return doc ? { id: ref.id, kind: doc.type, label: docLabel(doc) } : { id: ref.id, kind: ref.kind, label: UNAVAILABLE, unavailable: true }
  }
  const trace = Array.isArray(rawTrace)
    ? (rawTrace as TraceStep[]).map((step) => ({
        ...step,
        refs: readDocRefs(step.refs).map(({ id, kind }) => refOf({ id, kind, label: "" })),
      }))
    : undefined
  const sources = (Array.isArray(rest.sources) ? rest.sources : []).map((s) => {
    const masked = { ...s, title: UNAVAILABLE, author: "", sourceRef: null, date: null }
    if (s.kind === "odoo") {
      const requiresDocument = s.id.startsWith("odoo:finance-policy:") || s.id.startsWith("odoo:quote-margin:")
      return resolved.odooOk && (!requiresDocument || resolved.docs.has(s.id)) ? s : masked
    }
    if (s.kind === "rule") return s
    const item = resolved.items.get(s.id)
    return item ? { ...s, title: item.title, author: item.author, sourceRef: item.sourceRef, date: item.validatedAt } : masked
  })
  return { ...rest, sources, panel: Array.isArray(rest.panel) ? rest.panel : [], docs, ...(trace && { trace }) }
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
  const saved = rows.map((r) => (r.cards as RawCards | null) ?? null)
  const resolved = await resolveReferences(ctx, saved)
  const messages: StoredMessage[] = rows.map((r, i) => ({ id: r.id, role: r.role === "user" ? "user" : "assistant", content: r.content, cards: rebuildAnswer(saved[i], resolved) }))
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
  // Only references are saved: content is re-read, with permission checks, when the conversation is opened.
  const stored: SavedAnswer = {
    sources: input.answer.sources.map((s) => (isKnowledgeSource(s) ? { ...s, title: "", author: "", sourceRef: null, date: null } : s)),
    panel: input.answer.panel,
    missingData: input.answer.missingData,
    actions: input.answer.actions,
    harnessVersion: input.answer.harnessVersion,
    agents: input.agents,
    trace: input.answer.trace.map((step) => ({ ...step, refs: step.refs.map((ref) => ({ id: ref.id, kind: ref.kind, label: "" })) })),
    docs: input.answer.docs.map(toDocRef),
    charts: input.answer.charts,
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

