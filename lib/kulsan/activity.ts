// Server only: reads the KULSAN activity journal (system_logs) of the session's company.
import { and, count, desc, eq, inArray, sql } from "drizzle-orm"
import { db } from "@/db"
import { systemLogs, users } from "@/db/schema"
import { ACTIVITY_PAGE_SIZE, ACTIVITY_TYPES, type ActivityPage, type ActivityType } from "./activity-meta"
import type { KulsanContext } from "./knowledge"
import { can } from "./permissions"

export class ActivityError extends Error {
  constructor(public status: 403, message: string) {
    super(message)
  }
}

export async function listActivity(ctx: KulsanContext, filters: { type?: ActivityType; member?: string; page: number }): Promise<ActivityPage> {
  if (!can(ctx, "activity.view")) throw new ActivityError(403, "Your role cannot see the activity journal.")
  const where = and(
    sql`${systemLogs.metadata}->>'companyId' = ${ctx.companyId}`,
    filters.type ? eq(systemLogs.category, filters.type) : inArray(systemLogs.category, [...ACTIVITY_TYPES]),
    filters.member ? eq(systemLogs.userId, filters.member) : undefined,
  )
  const page = Math.max(1, filters.page)
  const [rows, [{ total }], members] = await Promise.all([
    db
      .select({ id: systemLogs.id, type: systemLogs.category, message: systemLogs.message, createdAt: systemLogs.createdAt, firstName: users.firstName, lastName: users.lastName })
      .from(systemLogs)
      .leftJoin(users, eq(users.id, systemLogs.userId))
      .where(where)
      .orderBy(desc(systemLogs.createdAt))
      .limit(ACTIVITY_PAGE_SIZE)
      .offset((page - 1) * ACTIVITY_PAGE_SIZE),
    db.select({ total: count() }).from(systemLogs).where(where),
    db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.companyId, ctx.companyId)),
  ])
  return {
    entries: rows.map((r) => ({ id: r.id, type: r.type, message: r.message, actor: `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim() || "Unknown", createdAt: r.createdAt.toISOString() })),
    total: Number(total),
    page,
    pageSize: ACTIVITY_PAGE_SIZE,
    members: members.map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`.trim() })).sort((a, b) => a.name.localeCompare(b.name)),
  }
}
