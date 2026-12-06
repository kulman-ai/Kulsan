// Pure module (no db import): KULSAN company roles, permission catalog and default matrix. Shared by server and client.

export const KULSAN_ROLES = ["company_admin", "executive", "manager", "employee", "intern"] as const
export type KulsanRole = (typeof KULSAN_ROLES)[number]

export const ROLE_LABELS: Record<KulsanRole, string> = {
  company_admin: "Company admin",
  executive: "Executive",
  manager: "Manager",
  employee: "Employee",
  intern: "Intern / guest",
}

export const ROLE_DESCRIPTIONS: Record<KulsanRole, string> = {
  company_admin: "Manages people, roles, integrations, agents, the company brain and rule approvals.",
  executive: "Asks My Kulsan for strategy, reads reports and company indicators, approves rules.",
  manager: "Head of a department: uses agents, proposes and approves rules for the team.",
  employee: "Uses My Kulsan, reads and shares knowledge, proposes rules.",
  intern: "Limited access: personal assistant, allowed documents and agents, own contributions.",
}

export const PERMISSION_GROUPS = [
  { key: "users", label: "People", actions: ["view", "invite", "edit", "suspend"] },
  { key: "roles", label: "Roles & permissions", actions: ["manage"] },
  { key: "conversations", label: "Conversations", actions: ["create", "view", "delete"] },
  { key: "brain", label: "Company brain", actions: ["view", "propose", "validate", "edit"] },
  { key: "knowledge", label: "Knowledge", actions: ["view", "create", "edit", "delete"] },
  { key: "harness", label: "Enterprise harness", actions: ["view", "propose", "approve", "archive"] },
  { key: "quotes", label: "Quote check", actions: ["view", "create"] },
  { key: "agents", label: "Agents", actions: ["view", "use", "configure", "admin"] },
  { key: "integrations", label: "Integrations", actions: ["view", "connect", "edit", "delete"] },
  { key: "reports", label: "Reports", actions: ["view", "create", "export"] },
  { key: "activity", label: "Activity", actions: ["view"] },
  { key: "strategy", label: "Strategy (leader assistant)", actions: ["use"] },
] as const

type Group = (typeof PERMISSION_GROUPS)[number]
export type Permission = { [G in Group as G["key"]]: `${G["key"]}.${G["actions"][number]}` }[Group["key"]]

export const PERMISSIONS: readonly Permission[] = PERMISSION_GROUPS.flatMap((g) => g.actions.map((a) => `${g.key}.${a}` as Permission))

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value)
}

export function isKulsanRole(value: string): value is KulsanRole {
  return (KULSAN_ROLES as readonly string[]).includes(value)
}

const MEMBER_BASE: Permission[] = [
  "conversations.create", "conversations.view", "conversations.delete",
  "brain.view", "brain.propose", "brain.validate",
  "knowledge.view",
  "harness.view",
  "quotes.view",
  "agents.view", "agents.use",
  "integrations.view",
]

/** Code defaults; a company admin overrides them per company in company_role_permissions. */
export const DEFAULT_ROLE_PERMISSIONS: Record<KulsanRole, readonly Permission[]> = {
  company_admin: PERMISSIONS,
  executive: [
    ...MEMBER_BASE,
    "users.view",
    "knowledge.create",
    "harness.propose", "harness.approve",
    "quotes.create",
    "reports.view", "reports.create", "reports.export",
    "activity.view",
    "strategy.use",
  ],
  manager: [
    ...MEMBER_BASE,
    "users.view",
    "knowledge.create", "knowledge.edit",
    "harness.propose", "harness.approve",
    "quotes.create",
    "integrations.connect",
    "reports.view", "reports.create",
    "activity.view",
  ],
  employee: [...MEMBER_BASE, "knowledge.create", "harness.propose", "quotes.create", "integrations.connect"],
  // Intern: validated brain only and own contributions; validating = the author confirming the share of their own card (RM1).
  intern: MEMBER_BASE,
}

/** Permissions a company admin can never lose, so a company cannot lock itself out of its own settings. */
export const LOCKED_PERMISSIONS: Partial<Record<KulsanRole, readonly Permission[]>> = {
  company_admin: ["users.view", "users.edit", "roles.manage"],
}

export function isLocked(role: KulsanRole, permission: Permission) {
  return LOCKED_PERMISSIONS[role]?.includes(permission) ?? false
}

export interface PermissionOverride {
  role: KulsanRole
  permission: Permission
  allowed: boolean
}

export function effectivePermissions(role: KulsanRole, overrides: readonly PermissionOverride[] = []): Set<Permission> {
  const set = new Set<Permission>(DEFAULT_ROLE_PERMISSIONS[role])
  for (const o of overrides) {
    if (o.role !== role || isLocked(role, o.permission)) continue
    if (o.allowed) set.add(o.permission)
    else set.delete(o.permission)
  }
  return set
}

// Without an explicit KULSAN role, only the company's first member keeps admin from the legacy "writer" role: invited writers must not become admins.
export function kulsanRoleFromRoleNames(roleNames: readonly string[], isCompanyOwner = false): KulsanRole {
  const explicit = KULSAN_ROLES.find((r) => roleNames.includes(r))
  if (explicit) return explicit
  if (roleNames.includes("writer")) return isCompanyOwner ? "company_admin" : "employee"
  if (roleNames.includes("reader")) return "employee"
  return "intern"
}

export const PLATFORM_ADMIN_ROLES = ["admin", "super_admin"] as const

export function isPlatformAdminRoles(roleNames: readonly string[]) {
  return roleNames.some((r) => (PLATFORM_ADMIN_ROLES as readonly string[]).includes(r))
}

/** NeoSaaS legacy company role kept in sync so the older writer/reader checks (payments, logo, MCP) still work. */
export function legacyRoleFor(role: KulsanRole): "writer" | "reader" {
  return role === "company_admin" ? "writer" : "reader"
}

export interface AccessSubject {
  companyId: string
  role: KulsanRole
  isPlatformAdmin: boolean
  permissions: ReadonlySet<Permission>
}

/** Another company's resource is always denied, platform admins included (they use the admin area). */
export function can(ctx: { access: AccessSubject }, permission: Permission, resourceCompanyId?: string | null): boolean {
  const { access } = ctx
  if (resourceCompanyId !== undefined && resourceCompanyId !== access.companyId) return false
  if (access.isPlatformAdmin) return true
  return access.permissions.has(permission)
}
