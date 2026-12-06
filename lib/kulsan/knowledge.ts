// Server only: company knowledge memory of My Kulsan.
import { and, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm"
import { db } from "@/db"
import { knowledgeItemVersions, knowledgeItems, users } from "@/db/schema"
import { getCurrentUser } from "@/lib/auth"
import { isOfflineDev } from "@/lib/dev/offline-mode"
import { loadAccess, logAccessChange } from "./access"
import { type ContributionView, type KnowledgeCategory, type KnowledgeVersionView, type KnowledgeVisibility } from "./knowledge-meta"
import { can, type AccessSubject, type Permission } from "./permissions"

export const KNOWLEDGE_KINDS = ["method", "rule", "tool", "figure", "workaround", "improvement"] as const
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number]

export interface KulsanContext {
  userId: string
  companyId: string
  userName: string
  /** Department set by a company admin (team page), used for department-only cards. */
  department: string | null
  access: AccessSubject
}

export type ContextResult =
  | { ok: true; ctx: KulsanContext }
  | { ok: false; status: 401 | 403 | 503; code: string; error: string }

export const NO_COMPANY_ERROR = "Join a company to use the company memory"

/** userId and companyId always come from the session and the users table, never from the request. */
export async function getKulsanContext(): Promise<ContextResult> {
  const session = await getCurrentUser()
  if (!session) return { ok: false, status: 401, code: "unauthenticated", error: "Not authenticated" }
  if (isOfflineDev()) {
    return { ok: false, status: 503, code: "offline", error: "The company memory is not available in offline demo mode" }
  }
  const user = await db.query.users.findFirst({
    where: eq(users.id, session.userId),
    columns: { id: true, companyId: true, firstName: true, lastName: true, isActive: true, department: true },
  })
  if (!user || !user.isActive) return { ok: false, status: 401, code: "unauthenticated", error: "Not authenticated" }
  if (!user.companyId) return { ok: false, status: 403, code: "no_company", error: NO_COMPANY_ERROR }
  const access = await loadAccess(user.id, user.companyId)
  return { ok: true, ctx: { userId: user.id, companyId: user.companyId, userName: `${user.firstName} ${user.lastName}`.trim(), department: user.department?.trim() || null, access } }
}

export class KnowledgeError extends Error {
  constructor(public status: 403 | 404 | 409, message: string) {
    super(message)
  }
}

function requirePermission(ctx: KulsanContext, permission: Permission, message: string) {
  if (!can(ctx, permission)) throw new KnowledgeError(403, message)
}

export interface ProposeInput {
  title: string
  content: string
  kind: KnowledgeKind
  sourceRef?: string | null
  reason?: string | null
  category?: KnowledgeCategory
  visibility?: KnowledgeVisibility
}

export async function proposeKnowledge(ctx: KulsanContext, input: ProposeInput) {
  requirePermission(ctx, "brain.propose", "Your role cannot propose knowledge cards.")
  const [row] = await db
    .insert(knowledgeItems)
    .values({
      companyId: ctx.companyId,
      authorId: ctx.userId,
      title: input.title,
      content: input.content,
      kind: input.kind,
      sourceRef: input.sourceRef ?? null,
      reason: input.reason ?? null,
      category: input.category ?? "general",
      visibility: input.visibility ?? "company",
      status: "proposed",
    })
    .returning()
  return row
}

/** The journal is company-wide: titles of department and private cards stay out of it. */
function logKnowledge(ctx: KulsanContext, item: { id: string; title: string; visibility: string }, message: string, details: Record<string, unknown>) {
  const open = item.visibility === "company"
  return logAccessChange({
    actorId: ctx.userId,
    companyId: ctx.companyId,
    category: "kulsan.knowledge",
    message: open ? `${message}: ${item.title}` : message,
    resourceId: item.id,
    details: { ...details, visibility: item.visibility, ...(open && { title: item.title }) },
  })
}

/** Loads an item the current user authored, still proposed (RM1: only the author decides). */
async function ownProposed(ctx: KulsanContext, id: string, permission: Permission = "brain.propose") {
  requirePermission(ctx, permission, "Your role cannot change knowledge cards.")
  const item = await db.query.knowledgeItems.findFirst({
    where: and(eq(knowledgeItems.id, id), eq(knowledgeItems.companyId, ctx.companyId)),
  })
  if (!item) throw new KnowledgeError(404, "This card does not exist anymore.")
  if (item.authorId !== ctx.userId) throw new KnowledgeError(403, "Only the author can change this card.")
  if (item.status !== "proposed") throw new KnowledgeError(409, "This card is already shared.")
  return item
}

export async function validateKnowledge(ctx: KulsanContext, id: string) {
  await ownProposed(ctx, id, "brain.validate")
  const now = new Date()
  const [row] = await db
    .update(knowledgeItems)
    .set({ status: "validated", validatedAt: now, updatedAt: now })
    .where(and(eq(knowledgeItems.id, id), eq(knowledgeItems.authorId, ctx.userId), eq(knowledgeItems.status, "proposed")))
    .returning()
  if (!row) throw new KnowledgeError(409, "This card is already shared.")
  await logKnowledge(ctx, row, "Knowledge card validated", { action: "validate" })
  return row
}

export interface EditPatch {
  title: string
  content: string
  category?: KnowledgeCategory
  visibility?: KnowledgeVisibility
}

const metaSet = (patch: EditPatch) => ({
  ...(patch.category && { category: patch.category }),
  ...(patch.visibility && { visibility: patch.visibility }),
})

export async function updateProposed(ctx: KulsanContext, id: string, patch: EditPatch) {
  await ownProposed(ctx, id)
  const [row] = await db
    .update(knowledgeItems)
    .set({ title: patch.title, content: patch.content, ...metaSet(patch), updatedAt: new Date() })
    .where(and(eq(knowledgeItems.id, id), eq(knowledgeItems.authorId, ctx.userId), eq(knowledgeItems.status, "proposed")))
    .returning()
  if (!row) throw new KnowledgeError(409, "This card is already shared.")
  return row
}

export async function deleteProposed(ctx: KulsanContext, id: string) {
  await ownProposed(ctx, id)
  await db
    .delete(knowledgeItems)
    .where(and(eq(knowledgeItems.id, id), eq(knowledgeItems.authorId, ctx.userId), eq(knowledgeItems.status, "proposed")))
}

export interface RetrievedItem {
  id: string
  title: string
  excerpt: string
  content: string
  kind: string
  author: string
  team: string | null
  sourceRef: string | null
  validatedAt: string | null
  category: string
  visibility: string
  version: number
  archived: boolean
}

export interface MemoryFilters {
  query?: string
  category?: KnowledgeCategory
  visibility?: KnowledgeVisibility
  /** true lists only archived cards. Needs knowledge.view. */
  archived?: boolean
}

const EXCERPT_LENGTH = 800

function excerpt(text: string, max = EXCERPT_LENGTH) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/** Up to 8 search words of 3+ letters, LIKE wildcards escaped. */
function searchTerms(query: string): string[] {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []
  return [...new Set(words)].slice(0, 8).map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`)
}

/** Company cards for everyone, department cards for the author's department, private cards for their author only. */
// The company admin sees every card of the company, private and department ones included; everyone else gets a filtered view.
function visibleTo(ctx: KulsanContext): SQL {
  if (ctx.access.role === "company_admin") return sql`true`
  return or(
    eq(knowledgeItems.authorId, ctx.userId),
    eq(knowledgeItems.visibility, "company"),
    ctx.department ? and(eq(knowledgeItems.visibility, "department"), eq(users.department, ctx.department)) : undefined,
  ) as SQL
}

async function searchValidated(ctx: KulsanContext, filters: MemoryFilters, limit: number): Promise<RetrievedItem[]> {
  requirePermission(ctx, "brain.view", "Your role cannot read the company memory.")
  if (filters.archived) requirePermission(ctx, "knowledge.view", "Your role cannot see archived cards.")
  const terms = searchTerms(filters.query ?? "")
  // Score = matching words, title hits count double; ILIKE keeps partial words (plurals) without any extension.
  const score: SQL<number> = terms.length
    ? sql<number>`(${sql.join(
        terms.map((t) => sql`(CASE WHEN ${knowledgeItems.title} ILIKE ${t} THEN 2 ELSE 0 END + CASE WHEN ${knowledgeItems.content} ILIKE ${t} THEN 1 ELSE 0 END)`),
        sql` + `,
      )})`
    : sql<number>`0`

  const where = and(
    eq(knowledgeItems.companyId, ctx.companyId),
    eq(knowledgeItems.status, "validated"),
    eq(knowledgeItems.archived, filters.archived === true),
    visibleTo(ctx),
    filters.category ? eq(knowledgeItems.category, filters.category) : undefined,
    filters.visibility ? eq(knowledgeItems.visibility, filters.visibility) : undefined,
    terms.length ? sql`${score} > 0` : undefined,
  )

  const rows = await db
    .select(retrievedColumns)
    .from(knowledgeItems)
    .innerJoin(users, eq(users.id, knowledgeItems.authorId))
    .where(where)
    // A bare constant in ORDER BY is read by Postgres as a column position, so order by score only when searching.
    .orderBy(...(terms.length ? [desc(score)] : []), desc(knowledgeItems.validatedAt))
    .limit(Math.min(Math.max(limit, 1), 50))

  return rows.map(toRetrieved)
}

const retrievedColumns = {
  id: knowledgeItems.id,
  title: knowledgeItems.title,
  content: knowledgeItems.content,
  kind: knowledgeItems.kind,
  sourceRef: knowledgeItems.sourceRef,
  validatedAt: knowledgeItems.validatedAt,
  category: knowledgeItems.category,
  visibility: knowledgeItems.visibility,
  version: knowledgeItems.version,
  archived: knowledgeItems.archived,
  firstName: users.firstName,
  lastName: users.lastName,
  position: users.position,
}

function toRetrieved(r: { id: string; title: string; content: string; kind: string; sourceRef: string | null; validatedAt: Date | null; category: string; visibility: string; version: number; archived: boolean; firstName: string; lastName: string; position: string | null }): RetrievedItem {
  return {
    id: r.id,
    title: r.title,
    excerpt: excerpt(r.content),
    content: r.content,
    kind: r.kind,
    author: `${r.firstName} ${r.lastName}`.trim(),
    team: r.position,
    sourceRef: r.sourceRef,
    validatedAt: r.validatedAt?.toISOString() ?? null,
    category: r.category,
    visibility: r.visibility,
    version: r.version,
    archived: r.archived,
  }
}

/** Same rules as a live answer (validated, not archived, visibleTo, brain.view), for cards already referenced by id. */
export async function getVisibleItems(ctx: KulsanContext, ids: string[]): Promise<Map<string, RetrievedItem>> {
  if (ids.length === 0 || !can(ctx, "brain.view")) return new Map()
  const rows = await db
    .select(retrievedColumns)
    .from(knowledgeItems)
    .innerJoin(users, eq(users.id, knowledgeItems.authorId))
    .where(and(inArray(knowledgeItems.id, ids), eq(knowledgeItems.companyId, ctx.companyId), eq(knowledgeItems.status, "validated"), eq(knowledgeItems.archived, false), visibleTo(ctx)))
  return new Map(rows.map((r) => [r.id, toRetrieved(r)]))
}

/** Serving a document file follows the cards: the caller needs to see a validated, non-archived card whose sourceRef points at it. */
export async function canReadDocument(ctx: KulsanContext, documentUrl: string): Promise<boolean> {
  if (!can(ctx, "brain.view")) return false
  const [row] = await db
    .select({ id: knowledgeItems.id })
    .from(knowledgeItems)
    .innerJoin(users, eq(users.id, knowledgeItems.authorId))
    .where(and(
      eq(knowledgeItems.companyId, ctx.companyId),
      eq(knowledgeItems.status, "validated"),
      eq(knowledgeItems.archived, false),
      visibleTo(ctx),
      or(eq(knowledgeItems.sourceRef, documentUrl), like(knowledgeItems.sourceRef, `${documentUrl}#%`)),
    ))
    .limit(1)
  return Boolean(row)
}

/** RM3: only validated, non-archived items of the caller's own company that the caller may see. */
export function retrieveKnowledge(ctx: KulsanContext, query: string, limit = 5) {
  return searchValidated(ctx, { query }, limit)
}

export function listCompanyKnowledge(ctx: KulsanContext, filters: MemoryFilters | string = {}) {
  return searchValidated(ctx, typeof filters === "string" ? { query: filters } : filters, 50)
}

/** Loads a card of the company that the caller may see: shared cards, or the caller's own proposals. */
async function visibleItem(ctx: KulsanContext, id: string) {
  const [row] = await db
    .select({ item: knowledgeItems })
    .from(knowledgeItems)
    .innerJoin(users, eq(users.id, knowledgeItems.authorId))
    .where(and(eq(knowledgeItems.id, id), eq(knowledgeItems.companyId, ctx.companyId), visibleTo(ctx), or(eq(knowledgeItems.status, "validated"), eq(knowledgeItems.authorId, ctx.userId))))
    .limit(1)
  if (!row) throw new KnowledgeError(404, "This card does not exist anymore.")
  return row.item
}

/** Editing a shared card keeps the previous content as a version (knowledge.edit). */
export async function editValidated(ctx: KulsanContext, id: string, patch: EditPatch) {
  requirePermission(ctx, "knowledge.edit", "Your role cannot edit shared cards.")
  const item = await visibleItem(ctx, id)
  if (item.status !== "validated") throw new KnowledgeError(409, "Only the author can edit a card that is not shared yet.")
  if (item.visibility === "private" && item.authorId !== ctx.userId) throw new KnowledgeError(403, "Only its author can change a private card.")
  if (patch.visibility && patch.visibility !== item.visibility && item.authorId !== ctx.userId && ctx.access.role !== "company_admin") {
    throw new KnowledgeError(403, "Only the author or a company admin can change who sees this card.")
  }
  const row = await db.transaction(async (tx) => {
    await tx.insert(knowledgeItemVersions).values({ itemId: item.id, version: item.version, title: item.title, content: item.content, category: item.category, visibility: item.visibility, editedBy: ctx.userId })
    const [updated] = await tx
      .update(knowledgeItems)
      .set({ title: patch.title, content: patch.content, ...metaSet(patch), version: item.version + 1, updatedAt: new Date() })
      .where(and(eq(knowledgeItems.id, id), eq(knowledgeItems.companyId, ctx.companyId), eq(knowledgeItems.version, item.version)))
      .returning()
    if (!updated) throw new KnowledgeError(409, "Someone else edited this card. Reload the page.")
    return updated
  })
  await logKnowledge(ctx, row, "Knowledge card edited", { action: "edit", version: row.version })
  return row
}

/** Archive instead of delete: the card leaves search and the agents but keeps its history (knowledge.delete). */
export async function setKnowledgeArchived(ctx: KulsanContext, id: string, archived: boolean) {
  requirePermission(ctx, "knowledge.delete", "Your role cannot archive cards.")
  const item = await visibleItem(ctx, id)
  if (item.status !== "validated") throw new KnowledgeError(409, "Only shared cards can be archived.")
  if (item.visibility === "private" && item.authorId !== ctx.userId) throw new KnowledgeError(403, "Only its author can change a private card.")
  const [row] = await db
    .update(knowledgeItems)
    .set({ archived, archivedAt: archived ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(knowledgeItems.id, id), eq(knowledgeItems.companyId, ctx.companyId)))
    .returning()
  await logKnowledge(ctx, item, `Knowledge card ${archived ? "archived" : "restored"}`, { action: archived ? "archive" : "unarchive" })
  return row
}

export async function listVersions(ctx: KulsanContext, id: string): Promise<KnowledgeVersionView[]> {
  requirePermission(ctx, "knowledge.view", "Your role cannot see card history.")
  const item = await visibleItem(ctx, id)
  const [author] = await db.select({ f: users.firstName, l: users.lastName }).from(users).where(eq(users.id, item.authorId))
  const past = await db
    .select({ v: knowledgeItemVersions, f: users.firstName, l: users.lastName })
    .from(knowledgeItemVersions)
    .innerJoin(users, eq(users.id, knowledgeItemVersions.editedBy))
    .where(eq(knowledgeItemVersions.itemId, id))
    .orderBy(desc(knowledgeItemVersions.version))
  return [
    { version: item.version, title: item.title, content: item.content, category: item.category, editedBy: `${author?.f ?? ""} ${author?.l ?? ""}`.trim() || "Unknown", createdAt: item.updatedAt.toISOString(), current: true },
    ...past.map((p) => ({ version: p.v.version, title: p.v.title, content: p.v.content, category: p.v.category, editedBy: `${p.f} ${p.l}`.trim(), createdAt: p.v.createdAt.toISOString(), current: false })),
  ]
}

/** The caller's own proposals with their status, whatever it is. */
export async function listContributions(ctx: KulsanContext): Promise<ContributionView[]> {
  requirePermission(ctx, "brain.view", "Your role cannot read the company memory.")
  const rows = await db
    .select()
    .from(knowledgeItems)
    .where(and(eq(knowledgeItems.companyId, ctx.companyId), eq(knowledgeItems.authorId, ctx.userId)))
    .orderBy(desc(knowledgeItems.createdAt))
    .limit(200)
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    kind: r.kind,
    category: r.category,
    visibility: r.visibility,
    version: r.version,
    status: r.archived ? "archived" : r.status,
    createdAt: r.createdAt.toISOString(),
    validatedAt: r.validatedAt?.toISOString() ?? null,
  }))
}


/** A proposal is edited by its author; a shared card needs knowledge.edit and gets a new version. */
export async function updateKnowledge(ctx: KulsanContext, id: string, patch: EditPatch) {
  const item = await visibleItem(ctx, id)
  return item.status === "proposed" ? updateProposed(ctx, id, patch) : editValidated(ctx, id, patch)
}
