// Server only: loads a member's KULSAN role and effective permissions from the database.
import { and, asc, eq, inArray } from "drizzle-orm"
import { db } from "@/db"
import { companyRolePermissions, roles, systemLogs, userRoles, users } from "@/db/schema"
import {
  effectivePermissions,
  isKulsanRole,
  isPermission,
  isPlatformAdminRoles,
  kulsanRoleFromRoleNames,
  type AccessSubject,
  type KulsanRole,
  type PermissionOverride,
} from "./permissions"

export async function getRoleNames(userId: string) {
  const rows = await db.select({ name: roles.name }).from(userRoles).innerJoin(roles, eq(userRoles.roleId, roles.id)).where(eq(userRoles.userId, userId))
  return rows.map((r) => r.name)
}

export async function getCompanyOverrides(companyId: string, role?: KulsanRole): Promise<PermissionOverride[]> {
  const rows = await db
    .select({ role: companyRolePermissions.role, permission: companyRolePermissions.permission, allowed: companyRolePermissions.allowed })
    .from(companyRolePermissions)
    .where(role ? and(eq(companyRolePermissions.companyId, companyId), eq(companyRolePermissions.role, role)) : eq(companyRolePermissions.companyId, companyId))
  return rows.flatMap((r) => (isKulsanRole(r.role) && isPermission(r.permission) ? [{ role: r.role, permission: r.permission, allowed: r.allowed }] : []))
}

export async function getCompanyOwnerId(companyId: string): Promise<string | null> {
  const [first] = await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).orderBy(asc(users.createdAt)).limit(1)
  return first?.id ?? null
}

export async function loadAccess(userId: string, companyId: string): Promise<AccessSubject> {
  const [roleNames, ownerId] = await Promise.all([getRoleNames(userId), getCompanyOwnerId(companyId)])
  const role = kulsanRoleFromRoleNames(roleNames, ownerId === userId)
  const overrides = await getCompanyOverrides(companyId, role)
  return { companyId, role, isPlatformAdmin: isPlatformAdminRoles(roleNames), permissions: effectivePermissions(role, overrides) }
}

/** Role of several members at once, for the team list. */
export async function getMemberRoles(userIds: string[], companyId: string): Promise<Map<string, KulsanRole>> {
  if (userIds.length === 0) return new Map()
  const ownerId = await getCompanyOwnerId(companyId)
  const rows = await db
    .select({ userId: userRoles.userId, name: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(inArray(userRoles.userId, userIds))
  const names = new Map<string, string[]>()
  for (const r of rows) names.set(r.userId, [...(names.get(r.userId) ?? []), r.name])
  return new Map(userIds.map((id) => [id, kulsanRoleFromRoleNames(names.get(id) ?? [], id === ownerId)]))
}

/** Governance history (spec 2.4): every role, status and permission change goes to system_logs. */
export async function logAccessChange(input: { actorId: string; companyId: string; category?: string; message: string; resourceId?: string; details: Record<string, unknown> }) {
  await db.insert(systemLogs).values({
    category: input.category ?? "kulsan.access",
    level: "info",
    message: input.message,
    userId: input.actorId,
    resourceId: input.resourceId ?? null,
    metadata: { companyId: input.companyId, ...input.details },
  })
}
