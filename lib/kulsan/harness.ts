// Server only: versioned harness rules of a company (RM6, RM7).
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/db"
import { harnessRules, users } from "@/db/schema"
import { hasRole } from "@/lib/auth/server"
import type { KulsanContext } from "./knowledge"
import type { RuleKey } from "./rules"

export class HarnessError extends Error {
  constructor(public status: 403 | 404 | 409, message: string) {
    super(message)
  }
}

// Company roles (reader, writer) are given to every member by default, so approval uses the platform admin roles.
const APPROVER_ROLES = ["admin", "super_admin"]

/** Single place deciding who approves rules and who opens the leader assistant. */
export function canApproveRules(ctx: KulsanContext) {
  return hasRole(ctx.userId, APPROVER_ROLES)
}

export interface RuleView {
  id: string
  key: string
  label: string
  value: number
  unit: string
  version: number | null
  status: "pending" | "active" | "archived" | "rejected"
  justification: string
  sourceRef: string | null
  proposedBy: string
  approvedBy: string | null
  createdAt: string
  approvedAt: string | null
  archivedAt: string | null
}

const proposer = alias(users, "proposer")
const approver = alias(users, "approver")

const fullName = (first: string | null, last: string | null) => (first === null ? null : `${first} ${last ?? ""}`.trim())

function selectRules() {
  return db
    .select({
      rule: harnessRules,
      proposerFirst: proposer.firstName,
      proposerLast: proposer.lastName,
      approverFirst: approver.firstName,
      approverLast: approver.lastName,
    })
    .from(harnessRules)
    .innerJoin(proposer, eq(proposer.id, harnessRules.proposedBy))
    .leftJoin(approver, eq(approver.id, harnessRules.approvedBy))
}

type RuleRow = Awaited<ReturnType<typeof selectRules>>[number]

function toView({ rule, proposerFirst, proposerLast, approverFirst, approverLast }: RuleRow): RuleView {
  return {
    id: rule.id,
    key: rule.key,
    label: rule.label,
    value: Number(rule.value),
    unit: rule.unit,
    version: rule.version,
    status: rule.status,
    justification: rule.justification,
    sourceRef: rule.sourceRef,
    proposedBy: fullName(proposerFirst, proposerLast) ?? "Unknown",
    approvedBy: fullName(approverFirst, approverLast),
    createdAt: rule.createdAt.toISOString(),
    approvedAt: rule.approvedAt?.toISOString() ?? null,
    archivedAt: rule.archivedAt?.toISOString() ?? null,
  }
}

export async function proposeRule(ctx: KulsanContext, input: { key: RuleKey; label: string; value: number; justification: string; sourceRef?: string | null }) {
  const [row] = await db
    .insert(harnessRules)
    .values({
      companyId: ctx.companyId,
      key: input.key,
      label: input.label,
      value: input.value,
      justification: input.justification,
      sourceRef: input.sourceRef ?? "Company rules form",
      proposedBy: ctx.userId,
      status: "pending",
    })
    .returning({ id: harnessRules.id })
  return row
}

async function ownPending(ctx: KulsanContext, id: string) {
  if (!(await canApproveRules(ctx))) throw new HarnessError(403, "Only an authorized approver can decide on a rule.")
  const rule = await db.query.harnessRules.findFirst({
    where: and(eq(harnessRules.id, id), eq(harnessRules.companyId, ctx.companyId)),
  })
  if (!rule) throw new HarnessError(404, "This rule does not exist anymore.")
  if (rule.status !== "pending") throw new HarnessError(409, "This rule was already decided.")
  return rule
}

/** RM7: in one transaction, archive the active version of the same key and activate this one with the next version number. */
export async function approveRule(ctx: KulsanContext, id: string) {
  const rule = await ownPending(ctx, id)
  try {
    return await db.transaction(async (tx) => {
      const now = new Date()
      const [{ last }] = await tx
        .select({ last: sql<number>`coalesce(max(${harnessRules.version}), 0)::int` })
        .from(harnessRules)
        .where(and(eq(harnessRules.companyId, ctx.companyId), eq(harnessRules.key, rule.key)))
      await tx
        .update(harnessRules)
        .set({ status: "archived", archivedAt: now })
        .where(and(eq(harnessRules.companyId, ctx.companyId), eq(harnessRules.key, rule.key), eq(harnessRules.status, "active")))
      const [activated] = await tx
        .update(harnessRules)
        .set({ status: "active", version: Number(last) + 1, approvedBy: ctx.userId, approvedAt: now })
        .where(and(eq(harnessRules.id, id), eq(harnessRules.companyId, ctx.companyId), eq(harnessRules.status, "pending")))
        .returning({ id: harnessRules.id, version: harnessRules.version })
      if (!activated) throw new HarnessError(409, "This rule was already decided.")
      return activated
    })
  } catch (error) {
    if (error instanceof HarnessError) throw error
    // 23505: the one-active-per-key index caught a concurrent approval.
    if ((error as { code?: string })?.code === "23505") throw new HarnessError(409, "Another approval happened at the same time. Reload the page.")
    throw error
  }
}

export async function rejectRule(ctx: KulsanContext, id: string) {
  await ownPending(ctx, id)
  const [row] = await db
    .update(harnessRules)
    .set({ status: "rejected" })
    .where(and(eq(harnessRules.id, id), eq(harnessRules.companyId, ctx.companyId), eq(harnessRules.status, "pending")))
    .returning({ id: harnessRules.id })
  if (!row) throw new HarnessError(409, "This rule was already decided.")
  return row
}

export interface ActiveRule extends RuleView {
  version: number
  previous: { value: number; version: number } | null
}

/** RM6: only an approved, active rule is ever returned; pending proposals have no effect. */
export async function getActiveRule(ctx: KulsanContext, key: RuleKey): Promise<ActiveRule | null> {
  const [active] = await selectRules()
    .where(and(eq(harnessRules.companyId, ctx.companyId), eq(harnessRules.key, key), eq(harnessRules.status, "active")))
    .limit(1)
  if (!active || active.rule.version === null) return null
  const [previous] = await db
    .select({ value: harnessRules.value, version: harnessRules.version })
    .from(harnessRules)
    .where(and(eq(harnessRules.companyId, ctx.companyId), eq(harnessRules.key, key), eq(harnessRules.status, "archived")))
    .orderBy(desc(harnessRules.version))
    .limit(1)
  return {
    ...toView(active),
    version: active.rule.version,
    previous: previous?.version != null ? { value: Number(previous.value), version: previous.version } : null,
  }
}

// Harness version = number of approved rule versions of the company, so every approval moves it forward.
export async function getHarnessVersion(ctx: KulsanContext) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(harnessRules)
    .where(and(eq(harnessRules.companyId, ctx.companyId), inArray(harnessRules.status, ["active", "archived"])))
  return `v${Number(n)}`
}

export async function listRules(ctx: KulsanContext) {
  const rows = (await selectRules().where(eq(harnessRules.companyId, ctx.companyId)).orderBy(desc(harnessRules.createdAt)).limit(200)).map(toView)
  const history = rows
    .filter((r) => r.status === "active" || r.status === "archived")
    .sort((a, b) => a.key.localeCompare(b.key) || (b.version ?? 0) - (a.version ?? 0))
  return {
    pending: rows.filter((r) => r.status === "pending"),
    active: rows.filter((r) => r.status === "active"),
    history,
    rejected: rows.filter((r) => r.status === "rejected").slice(0, 10),
    harnessVersion: `v${history.length}`,
  }
}
