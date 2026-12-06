// Server only: team members, invitations and per-company permission overrides of a KULSAN company.
import crypto from "crypto"
import { and, desc, eq, inArray } from "drizzle-orm"
import { db } from "@/db"
import { companies, companyRolePermissions, roles, userInvitations, userRoles, users } from "@/db/schema"
import { emailRouter } from "@/lib/email"
import { getPlatformConfig } from "@/lib/config"
import { getCompanyOverrides, getMemberRoles, logAccessChange } from "./access"
import type { KulsanContext } from "./knowledge"
import {
  can,
  DEFAULT_ROLE_PERMISSIONS,
  effectivePermissions,
  isKulsanRole,
  isLocked,
  KULSAN_ROLES,
  legacyRoleFor,
  PERMISSIONS,
  ROLE_LABELS,
  type KulsanRole,
  type Permission,
} from "./permissions"

export class TeamError extends Error {
  constructor(public status: 400 | 403 | 404 | 409, message: string) {
    super(message)
  }
}

const INVITE_DAYS = 7

export type MemberStatus = "active" | "suspended"
export type InvitationStatus = "pending" | "expired"

export interface MemberView {
  id: string
  firstName: string
  lastName: string
  email: string
  jobTitle: string | null
  department: string | null
  role: KulsanRole
  status: MemberStatus
  isSelf: boolean
  createdAt: string
}

export interface InvitationView {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  jobTitle: string | null
  department: string | null
  role: KulsanRole
  status: InvitationStatus
  createdAt: string
  expiresAt: string
}

export interface RoleMatrixView {
  role: KulsanRole
  permissions: Permission[]
  overridden: Permission[]
}

function need(ctx: KulsanContext, permission: Permission, message: string) {
  if (!can(ctx, permission)) throw new TeamError(403, message)
}

/** Granting the company admin role is itself a permission change, so it needs roles.manage. */
function assertCanGrant(ctx: KulsanContext, role: KulsanRole) {
  if (role === "company_admin" && !can(ctx, "roles.manage")) throw new TeamError(403, "Only a company admin can grant the company admin role.")
}

async function roleIds(names: string[]) {
  const rows = await db.select({ id: roles.id, name: roles.name }).from(roles).where(inArray(roles.name, names))
  return new Map(rows.map((r) => [r.name, r.id]))
}

async function getMatrix(companyId: string): Promise<RoleMatrixView[]> {
  const overrides = await getCompanyOverrides(companyId)
  return KULSAN_ROLES.map((role) => {
    const effective = effectivePermissions(role, overrides)
    const defaults = new Set(DEFAULT_ROLE_PERMISSIONS[role])
    return {
      role,
      permissions: PERMISSIONS.filter((p) => effective.has(p)),
      overridden: PERMISSIONS.filter((p) => effective.has(p) !== defaults.has(p)),
    }
  })
}

export async function getTeam(ctx: KulsanContext) {
  need(ctx, "users.view", "Your role cannot see the team.")
  const members = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
      position: users.position,
      department: users.department,
      isActive: users.isActive,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.companyId, ctx.companyId))
    .orderBy(users.firstName)
  const memberRoles = await getMemberRoles(members.map((m) => m.id), ctx.companyId)

  const invitationRows = await db
    .select({ invitation: userInvitations, roleName: roles.name })
    .from(userInvitations)
    .innerJoin(roles, eq(roles.id, userInvitations.roleId))
    .where(and(eq(userInvitations.companyId, ctx.companyId), eq(userInvitations.status, "pending")))
    .orderBy(desc(userInvitations.createdAt))

  const now = Date.now()
  return {
    members: members.map<MemberView>((m) => ({
      id: m.id,
      firstName: m.firstName,
      lastName: m.lastName,
      email: m.email,
      jobTitle: m.position,
      department: m.department,
      role: memberRoles.get(m.id) ?? "intern",
      status: m.isActive ? "active" : "suspended",
      isSelf: m.id === ctx.userId,
      createdAt: m.createdAt.toISOString(),
    })),
    invitations: invitationRows.map<InvitationView>(({ invitation: i, roleName }) => ({
      id: i.id,
      email: i.email,
      firstName: i.firstName,
      lastName: i.lastName,
      jobTitle: i.jobTitle,
      department: i.department,
      role: isKulsanRole(roleName) ? roleName : roleName === "writer" ? "company_admin" : "employee",
      status: i.expiresAt.getTime() < now ? "expired" : "pending",
      createdAt: i.createdAt.toISOString(),
      expiresAt: i.expiresAt.toISOString(),
    })),
    matrix: await getMatrix(ctx.companyId),
  }
}

function inviteUrl(token: string, requestOrigin: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || requestOrigin
  return `${base}/auth/accept-invite?token=${token}`
}

async function sendInvitationEmail(ctx: KulsanContext, invitation: { email: string; token: string; role: KulsanRole }, requestOrigin: string) {
  const company = await db.query.companies.findFirst({ where: eq(companies.id, ctx.companyId), columns: { name: true } })
  const platformConfig = await getPlatformConfig()
  const result = await emailRouter.sendEmail({
    to: [invitation.email],
    template: "user_invitation",
    data: {
      email: invitation.email,
      inviterName: ctx.userName || "Someone",
      companyName: company?.name || "the team",
      actionUrl: inviteUrl(invitation.token, requestOrigin),
      siteName: platformConfig.siteName,
      roleName: ROLE_LABELS[invitation.role],
    },
  })
  if (!result.success) console.warn("[kulsan] invitation email not sent:", result.error ?? "unknown")
  return result.success
}

export interface InviteInput {
  email: string
  role: KulsanRole
  firstName?: string | null
  lastName?: string | null
  jobTitle?: string | null
  department?: string | null
}

export async function inviteMember(ctx: KulsanContext, input: InviteInput, requestOrigin: string) {
  need(ctx, "users.invite", "Your role cannot invite people.")
  assertCanGrant(ctx, input.role)
  const existing = await db.query.users.findFirst({ where: eq(users.email, input.email), columns: { id: true } })
  if (existing) throw new TeamError(409, "A user with this email already exists.")
  const pending = await db.query.userInvitations.findFirst({
    where: and(eq(userInvitations.companyId, ctx.companyId), eq(userInvitations.email, input.email), eq(userInvitations.status, "pending")),
    columns: { id: true },
  })
  if (pending) throw new TeamError(409, "This person already has a pending invitation. Resend it instead.")
  const ids = await roleIds([input.role])
  const roleId = ids.get(input.role)
  if (!roleId) throw new TeamError(400, "The KULSAN roles are not installed yet. Apply the latest database migration.")

  const token = crypto.randomBytes(32).toString("hex")
  const [invitation] = await db
    .insert(userInvitations)
    .values({
      email: input.email,
      companyId: ctx.companyId,
      roleId,
      invitedBy: ctx.userId,
      firstName: input.firstName || null,
      lastName: input.lastName || null,
      jobTitle: input.jobTitle || null,
      department: input.department || null,
      token,
      status: "pending",
      expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    })
    .returning({ id: userInvitations.id, email: userInvitations.email, status: userInvitations.status, expiresAt: userInvitations.expiresAt })

  await logAccessChange({ actorId: ctx.userId, companyId: ctx.companyId, message: `Invited ${input.email} as ${ROLE_LABELS[input.role]}`, resourceId: invitation.id, details: { action: "invite", role: input.role } })
  const emailSent = await sendInvitationEmail(ctx, { email: input.email, token, role: input.role }, requestOrigin)
  return { invitation, emailSent }
}

async function ownPendingInvitation(ctx: KulsanContext, id: string) {
  need(ctx, "users.invite", "Your role cannot manage invitations.")
  const [row] = await db
    .select({ invitation: userInvitations, roleName: roles.name })
    .from(userInvitations)
    .innerJoin(roles, eq(roles.id, userInvitations.roleId))
    .where(and(eq(userInvitations.id, id), eq(userInvitations.companyId, ctx.companyId)))
    .limit(1)
  if (!row) throw new TeamError(404, "This invitation does not exist anymore.")
  if (row.invitation.status !== "pending") throw new TeamError(409, "This invitation was already used or revoked.")
  return row
}

/** Resending renews the token and the 7-day validity, so an old link stops working. */
export async function resendInvitation(ctx: KulsanContext, id: string, requestOrigin: string) {
  const { invitation, roleName } = await ownPendingInvitation(ctx, id)
  const role: KulsanRole = isKulsanRole(roleName) ? roleName : roleName === "writer" ? "company_admin" : "employee"
  const token = crypto.randomBytes(32).toString("hex")
  await db
    .update(userInvitations)
    .set({ token, expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000) })
    .where(and(eq(userInvitations.id, id), eq(userInvitations.companyId, ctx.companyId)))
  await logAccessChange({ actorId: ctx.userId, companyId: ctx.companyId, message: `Resent the invitation of ${invitation.email}`, resourceId: id, details: { action: "invite.resend" } })
  return { emailSent: await sendInvitationEmail(ctx, { email: invitation.email, token, role }, requestOrigin) }
}

export async function revokeInvitation(ctx: KulsanContext, id: string) {
  const { invitation } = await ownPendingInvitation(ctx, id)
  await db
    .update(userInvitations)
    .set({ status: "revoked" })
    .where(and(eq(userInvitations.id, id), eq(userInvitations.companyId, ctx.companyId), eq(userInvitations.status, "pending")))
  await logAccessChange({ actorId: ctx.userId, companyId: ctx.companyId, message: `Revoked the invitation of ${invitation.email}`, resourceId: id, details: { action: "invite.revoke" } })
}

async function countActiveAdmins(companyId: string) {
  const members = await db.select({ id: users.id }).from(users).where(and(eq(users.companyId, companyId), eq(users.isActive, true)))
  const memberRoles = await getMemberRoles(members.map((m) => m.id), ctx.companyId)
  return [...memberRoles.values()].filter((r) => r === "company_admin").length
}

/** Replaces the member's KULSAN role and keeps the NeoSaaS writer/reader role in sync. */
export async function setMemberRole(memberId: string, role: KulsanRole) {
  const allNames = [...KULSAN_ROLES, "writer", "reader"]
  const ids = await roleIds(allNames)
  const kulsanRoleId = ids.get(role)
  const legacyId = ids.get(legacyRoleFor(role))
  if (!kulsanRoleId) throw new TeamError(400, "The KULSAN roles are not installed yet. Apply the latest database migration.")
  const toRemove = allNames.map((n) => ids.get(n)).filter((id): id is string => Boolean(id))
  await db.transaction(async (tx) => {
    await tx.delete(userRoles).where(and(eq(userRoles.userId, memberId), inArray(userRoles.roleId, toRemove)))
    await tx.insert(userRoles).values([{ userId: memberId, roleId: kulsanRoleId }, ...(legacyId ? [{ userId: memberId, roleId: legacyId }] : [])]).onConflictDoNothing()
  })
}

export interface MemberPatch {
  role?: KulsanRole
  status?: MemberStatus
  jobTitle?: string | null
  department?: string | null
}

export async function updateMember(ctx: KulsanContext, memberId: string, patch: MemberPatch) {
  const member = await db.query.users.findFirst({
    where: and(eq(users.id, memberId), eq(users.companyId, ctx.companyId)),
    columns: { id: true, email: true, isActive: true, position: true, department: true },
  })
  if (!member) throw new TeamError(404, "This person is not in your company.")
  const currentRole = (await getMemberRoles([memberId], ctx.companyId)).get(memberId) ?? "intern"
  const isSelf = memberId === ctx.userId

  if (patch.role !== undefined || patch.jobTitle !== undefined || patch.department !== undefined) {
    need(ctx, "users.edit", "Your role cannot edit people.")
  }
  if (patch.status !== undefined) {
    need(ctx, "users.suspend", "Your role cannot suspend people.")
    if (currentRole === "company_admin") assertCanGrant(ctx, currentRole)
  }
  if (isSelf && (patch.role !== undefined || patch.status !== undefined)) throw new TeamError(400, "You cannot change your own role or status.")

  const roleChanges = patch.role !== undefined && patch.role !== currentRole
  if (roleChanges) {
    assertCanGrant(ctx, patch.role!)
    if (currentRole === "company_admin") assertCanGrant(ctx, currentRole)
  }
  const removesAdmin = currentRole === "company_admin" && member.isActive && (roleChanges || patch.status === "suspended")
  if (removesAdmin && (await countActiveAdmins(ctx.companyId)) <= 1) throw new TeamError(409, "The company needs at least 1 active company admin.")

  const set: Partial<typeof users.$inferInsert> = {}
  if (patch.jobTitle !== undefined) set.position = patch.jobTitle || null
  if (patch.department !== undefined) set.department = patch.department || null
  if (patch.status !== undefined) set.isActive = patch.status === "active"
  if (Object.keys(set).length > 0) {
    await db.update(users).set({ ...set, updatedAt: new Date() }).where(and(eq(users.id, memberId), eq(users.companyId, ctx.companyId)))
  }
  if (roleChanges) await setMemberRole(memberId, patch.role!)

  const changes: Record<string, unknown> = {}
  if (roleChanges) changes.role = { from: currentRole, to: patch.role }
  if (patch.status !== undefined && (patch.status === "active") !== member.isActive) changes.status = { from: member.isActive ? "active" : "suspended", to: patch.status }
  if (patch.jobTitle !== undefined && (patch.jobTitle || null) !== member.position) changes.jobTitle = { from: member.position, to: patch.jobTitle || null }
  if (patch.department !== undefined && (patch.department || null) !== member.department) changes.department = { from: member.department, to: patch.department || null }
  if (Object.keys(changes).length > 0) {
    await logAccessChange({ actorId: ctx.userId, companyId: ctx.companyId, message: `Updated ${member.email}: ${Object.keys(changes).join(", ")}`, resourceId: memberId, details: { action: "member.update", ...changes } })
  }
}

/** allowed = null resets the permission to the code default of the role. */
export async function setRolePermission(ctx: KulsanContext, role: KulsanRole, permission: Permission, allowed: boolean | null) {
  need(ctx, "roles.manage", "Only a company admin can change permissions.")
  if (isLocked(role, permission)) throw new TeamError(400, "This permission is locked so the company cannot lose access to its own settings.")
  const isDefault = DEFAULT_ROLE_PERMISSIONS[role].includes(permission)
  if (allowed === null || allowed === isDefault) {
    await db
      .delete(companyRolePermissions)
      .where(and(eq(companyRolePermissions.companyId, ctx.companyId), eq(companyRolePermissions.role, role), eq(companyRolePermissions.permission, permission)))
  } else {
    await db
      .insert(companyRolePermissions)
      .values({ companyId: ctx.companyId, role, permission, allowed, updatedBy: ctx.userId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [companyRolePermissions.companyId, companyRolePermissions.role, companyRolePermissions.permission],
        set: { allowed, updatedBy: ctx.userId, updatedAt: new Date() },
      })
  }
  const effective = allowed ?? isDefault
  await logAccessChange({
    actorId: ctx.userId,
    companyId: ctx.companyId,
    message: `${effective ? "Granted" : "Removed"} ${permission} for ${ROLE_LABELS[role]}`,
    details: { action: "permission.update", role, permission, allowed: effective, isDefault: effective === isDefault },
  })
  return getMatrix(ctx.companyId)
}
