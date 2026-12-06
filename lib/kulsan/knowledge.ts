// Server only: company knowledge memory of My Kulsan.
import { and, desc, eq, sql, type SQL } from "drizzle-orm"
import { db } from "@/db"
import { knowledgeItems, users } from "@/db/schema"
import { getCurrentUser } from "@/lib/auth"
import { isOfflineDev } from "@/lib/dev/offline-mode"
import { loadAccess } from "./access"
import { can, type AccessSubject, type Permission } from "./permissions"

export const KNOWLEDGE_KINDS = ["method", "rule", "tool", "figure", "workaround", "improvement"] as const
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number]

export interface KulsanContext {
  userId: string
  companyId: string
  userName: string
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
    columns: { id: true, companyId: true, firstName: true, lastName: true, isActive: true },
  })
  if (!user || !user.isActive) return { ok: false, status: 401, code: "unauthenticated", error: "Not authenticated" }
  if (!user.companyId) return { ok: false, status: 403, code: "no_company", error: NO_COMPANY_ERROR }
  const access = await loadAccess(user.id, user.companyId)
  return { ok: true, ctx: { userId: user.id, companyId: user.companyId, userName: `${user.firstName} ${user.lastName}`.trim(), access } }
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
      status: "proposed",
    })
    .returning()
  return row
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
  return row
}

export async function updateProposed(ctx: KulsanContext, id: string, patch: { title: string; content: string }) {
  await ownProposed(ctx, id)
  const [row] = await db
    .update(knowledgeItems)
    .set({ title: patch.title, content: patch.content, updatedAt: new Date() })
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
  kind: string
  author: string
  team: string | null
  sourceRef: string | null
  validatedAt: string | null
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

async function searchValidated(ctx: KulsanContext, query: string, limit: number): Promise<RetrievedItem[]> {
  requirePermission(ctx, "brain.view", "Your role cannot read the company memory.")
  const terms = searchTerms(query)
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
    terms.length ? sql`${score} > 0` : undefined,
  )

  const rows = await db
    .select({
      id: knowledgeItems.id,
      title: knowledgeItems.title,
      content: knowledgeItems.content,
      kind: knowledgeItems.kind,
      sourceRef: knowledgeItems.sourceRef,
      validatedAt: knowledgeItems.validatedAt,
      firstName: users.firstName,
      lastName: users.lastName,
      position: users.position,
    })
    .from(knowledgeItems)
    .innerJoin(users, eq(users.id, knowledgeItems.authorId))
    .where(where)
    .orderBy(desc(score), desc(knowledgeItems.validatedAt))
    .limit(Math.min(Math.max(limit, 1), 50))

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    excerpt: excerpt(r.content),
    kind: r.kind,
    author: `${r.firstName} ${r.lastName}`.trim(),
    team: r.position,
    sourceRef: r.sourceRef,
    validatedAt: r.validatedAt?.toISOString() ?? null,
  }))
}

/** RM3: only validated items of the caller's own company. */
export function retrieveKnowledge(ctx: KulsanContext, query: string, limit = 5) {
  return searchValidated(ctx, query, limit)
}

export function listCompanyKnowledge(ctx: KulsanContext, query = "") {
  return searchValidated(ctx, query, 50)
}
