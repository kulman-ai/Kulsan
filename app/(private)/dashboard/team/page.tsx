"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Lock, MailPlus, RotateCw, ShieldCheck, UserX, UsersRound, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatDate, PageHeader, postJson, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import {
  DEFAULT_ROLE_PERMISSIONS,
  isLocked,
  KULSAN_ROLES,
  PERMISSION_GROUPS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type KulsanRole,
  type Permission,
} from "@/lib/kulsan/permissions"
import type { InvitationView, MemberView, RoleMatrixView } from "@/lib/kulsan/team"

interface TeamData {
  members: MemberView[]
  invitations: InvitationView[]
  matrix: RoleMatrixView[]
  me: { id: string; role: KulsanRole }
  can: { invite: boolean; edit: boolean; suspend: boolean; manageRoles: boolean }
}

const UNAVAILABLE = "The team is not available right now. Try again in a moment."

function sendJson<T>(url: string, method: "PATCH" | "PUT" | "DELETE", body?: unknown) {
  return requestJson<T>(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })
}

function RoleBadge({ role }: { role: KulsanRole }) {
  return (
    <Badge variant={role === "company_admin" ? "default" : "outline"} className="whitespace-nowrap">
      {ROLE_LABELS[role]}
    </Badge>
  )
}

function StatusBadge({ status }: { status: MemberView["status"] | InvitationView["status"] }) {
  const styles: Record<string, string> = {
    active: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
    suspended: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
    expired: "bg-muted text-muted-foreground",
  }
  const labels: Record<string, string> = { active: "Active", suspended: "Suspended", pending: "Invitation pending", expired: "Invitation expired" }
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium", styles[status])}>{labels[status]}</span>
}

function RoleSelect({ value, onChange, allowAdmin, id, disabled }: { value: KulsanRole; onChange: (role: KulsanRole) => void; allowAdmin: boolean; id?: string; disabled?: boolean }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as KulsanRole)} disabled={disabled}>
      <SelectTrigger id={id} className="w-full cursor-pointer" aria-label="KULSAN role">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {KULSAN_ROLES.filter((r) => allowAdmin || r !== "company_admin" || r === value).map((r) => (
          <SelectItem key={r} value={r} className="cursor-pointer">
            {ROLE_LABELS[r]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const EMPTY_INVITE = { firstName: "", lastName: "", email: "", jobTitle: "", department: "", role: "employee" as KulsanRole }

function InviteDialog({ open, onOpenChange, allowAdmin, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; allowAdmin: boolean; onDone: () => void }) {
  const [form, setForm] = useState(EMPTY_INVITE)
  const [busy, setBusy] = useState(false)
  const field = (key: keyof typeof EMPTY_INVITE) => ({
    id: `invite-${key}`,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
  })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await postJson<{ message: string; emailSent: boolean }>("/api/users/invite", form, "The invitation could not be sent.")
    setBusy(false)
    if (!res.ok) return notify.error(res.message)
    if (res.data.emailSent) notify.success(res.data.message)
    else notify.warning(res.data.message)
    setForm(EMPTY_INVITE)
    onOpenChange(false)
    onDone()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Invite a colleague</DialogTitle>
            <DialogDescription>They receive a link to join the company, set a password and reach only what their role allows.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="invite-firstName">First name</Label>
              <Input {...field("firstName")} maxLength={80} autoComplete="off" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-lastName">Last name</Label>
              <Input {...field("lastName")} maxLength={80} autoComplete="off" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="invite-email">Email</Label>
              <Input {...field("email")} type="email" required maxLength={254} autoComplete="off" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-jobTitle">Job title</Label>
              <Input {...field("jobTitle")} maxLength={120} placeholder="Accountant" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-department">Department</Label>
              <Input {...field("department")} maxLength={120} placeholder="Accounting" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="invite-role">KULSAN role</Label>
              <RoleSelect id="invite-role" value={form.role} onChange={(role) => setForm({ ...form, role })} allowAdmin={allowAdmin} />
              <p className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[form.role]}</p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="cursor-pointer" disabled={busy}>
              {busy ? "Sending…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function permissionLabel(permission: Permission) {
  const [group, action] = permission.split(".")
  const g = PERMISSION_GROUPS.find((x) => x.key === group)
  return `${g?.label ?? group}: ${action}`
}

function MemberSheet({ member, data, onClose, onDone }: { member: MemberView; data: TeamData; onClose: () => void; onDone: () => void }) {
  const [jobTitle, setJobTitle] = useState(member.jobTitle ?? "")
  const [department, setDepartment] = useState(member.department ?? "")
  const [busy, setBusy] = useState(false)

  const effective = data.matrix.find((m) => m.role === member.role)?.permissions ?? []
  const canChangeRole = data.can.edit && !member.isSelf && (member.role !== "company_admin" || data.can.manageRoles)

  async function patch(body: Record<string, unknown>, success: string) {
    setBusy(true)
    const res = await sendJson<{ ok: true }>(`/api/kulsan/team/members/${member.id}`, "PATCH", body)
    setBusy(false)
    if (!res.ok) return notify.error(res.message)
    notify.success(success)
    onDone()
  }

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {member.firstName} {member.lastName}
          </SheetTitle>
          <SheetDescription className="break-all">{member.email}</SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <RoleBadge role={member.role} />
            <StatusBadge status={member.status} />
            <span className="text-xs text-muted-foreground">Joined {formatDate(member.createdAt)}</span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="member-role">Role</Label>
            <RoleSelect
              id="member-role"
              value={member.role}
              allowAdmin={data.can.manageRoles}
              disabled={!canChangeRole || busy}
              onChange={(role) => patch({ role }, `Role changed to ${ROLE_LABELS[role]}.`)}
            />
            {member.isSelf && <p className="text-xs text-muted-foreground">You cannot change your own role.</p>}
          </div>

          {data.can.edit && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                patch({ jobTitle, department }, "Profile saved.")
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="member-job">Job title</Label>
                <Input id="member-job" value={jobTitle} maxLength={120} onChange={(e) => setJobTitle(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="member-department">Department</Label>
                <Input id="member-department" value={department} maxLength={120} onChange={(e) => setDepartment(e.target.value)} />
              </div>
              <Button type="submit" variant="outline" size="sm" className="cursor-pointer" disabled={busy}>
                Save profile
              </Button>
            </form>
          )}

          {data.can.suspend && !member.isSelf && (
            <Button
              variant={member.status === "active" ? "destructive" : "default"}
              size="sm"
              className="cursor-pointer"
              disabled={busy}
              onClick={() =>
                patch({ status: member.status === "active" ? "suspended" : "active" }, member.status === "active" ? "Account suspended." : "Account reactivated.")
              }
            >
              <UserX className="size-4" aria-hidden="true" />
              {member.status === "active" ? "Suspend account" : "Reactivate account"}
            </Button>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Effective permissions ({effective.length})</p>
            <ul className="flex flex-wrap gap-1.5">
              {effective.map((p) => (
                <li key={p}>
                  <Badge variant="secondary" className="font-normal">
                    {permissionLabel(p)}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function PeopleTab({ data, onOpen, onDone }: { data: TeamData; onOpen: (m: MemberView) => void; onDone: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null)

  async function invitationAction(inv: InvitationView, action: "resend" | "revoke") {
    setBusyId(inv.id)
    const res =
      action === "resend"
        ? await postJson<{ emailSent: boolean }>(`/api/kulsan/team/invitations/${inv.id}/resend`)
        : await sendJson<{ ok: true }>(`/api/kulsan/team/invitations/${inv.id}`, "DELETE")
    setBusyId(null)
    if (!res.ok) return notify.error(res.message)
    if (action === "resend" && !(res.data as { emailSent: boolean }).emailSent) notify.warning("Link renewed, but the email could not be sent.")
    else notify.success(action === "resend" ? `Invitation resent to ${inv.email}.` : `Invitation of ${inv.email} revoked.`)
    onDone()
  }

  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead className="hidden md:table-cell">Job</TableHead>
              <TableHead className="hidden lg:table-cell">Department</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="hidden sm:table-cell">Status</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.members.map((m) => (
              <TableRow key={m.id} className="cursor-pointer" onClick={() => onOpen(m)}>
                <TableCell>
                  <p className="font-medium">
                    {m.firstName} {m.lastName}
                    {m.isSelf && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                  </p>
                  <p className="max-w-[160px] truncate text-xs text-muted-foreground sm:max-w-none">{m.email}</p>
                </TableCell>
                <TableCell className="hidden md:table-cell">{m.jobTitle ?? "–"}</TableCell>
                <TableCell className="hidden lg:table-cell">{m.department ?? "–"}</TableCell>
                <TableCell>
                  <RoleBadge role={m.role} />
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <StatusBadge status={m.status} />
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" className="cursor-pointer" aria-label={`Open ${m.firstName} ${m.lastName}`} onClick={(e) => (e.stopPropagation(), onOpen(m))}>
                    Details
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {data.invitations.map((inv) => (
              <TableRow key={inv.id}>
                <TableCell>
                  <p className="font-medium">{[inv.firstName, inv.lastName].filter(Boolean).join(" ") || "Invited"}</p>
                  <p className="max-w-[160px] truncate text-xs text-muted-foreground sm:max-w-none">{inv.email}</p>
                </TableCell>
                <TableCell className="hidden md:table-cell">{inv.jobTitle ?? "–"}</TableCell>
                <TableCell className="hidden lg:table-cell">{inv.department ?? "–"}</TableCell>
                <TableCell>
                  <RoleBadge role={inv.role} />
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <StatusBadge status={inv.status} />
                </TableCell>
                <TableCell className="text-right">
                  {data.can.invite && (
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="cursor-pointer" disabled={busyId === inv.id} aria-label={`Resend the invitation to ${inv.email}`} onClick={() => invitationAction(inv, "resend")}>
                        <RotateCw className="size-4" aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon" className="cursor-pointer text-destructive" disabled={busyId === inv.id} aria-label={`Revoke the invitation of ${inv.email}`} onClick={() => invitationAction(inv, "revoke")}>
                        <X className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function RolesTab({ data, onMatrix }: { data: TeamData; onMatrix: (matrix: RoleMatrixView[]) => void }) {
  const [busy, setBusy] = useState(false)
  const byRole = useMemo(() => new Map(data.matrix.map((m) => [m.role, new Set(m.permissions)])), [data.matrix])

  async function toggle(role: KulsanRole, permission: Permission, allowed: boolean) {
    setBusy(true)
    const isDefault = DEFAULT_ROLE_PERMISSIONS[role].includes(permission)
    const res = await sendJson<{ matrix: RoleMatrixView[] }>("/api/kulsan/team/permissions", "PUT", { role, permission, allowed: allowed === isDefault ? null : allowed })
    setBusy(false)
    if (!res.ok) return notify.error(res.message)
    onMatrix(res.data.matrix)
    notify.success(`${allowed ? "Granted" : "Removed"} ${permissionLabel(permission)} for ${ROLE_LABELS[role]}.`)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Roles & permissions</CardTitle>
        <CardDescription>
          {data.can.manageRoles
            ? "Toggle a permission to override the default of a role for your company. Every change is logged."
            : "Read only: only a company admin can change permissions."}
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-2 pr-3 font-medium">Permission</th>
              {KULSAN_ROLES.map((r) => (
                <th key={r} className="px-2 py-2 text-center font-medium" title={ROLE_DESCRIPTIONS[r]}>
                  {ROLE_LABELS[r]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_GROUPS.map((g) =>
              g.actions.map((action, i) => {
                const permission = `${g.key}.${action}` as Permission
                return (
                  <tr key={permission} className={cn("border-b last:border-0", i === 0 && "border-t-2")}>
                    <td className="py-2 pr-3">
                      {i === 0 && <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</span>}
                      <span className="capitalize">{action}</span>
                    </td>
                    {KULSAN_ROLES.map((role) => {
                      const allowed = byRole.get(role)?.has(permission) ?? false
                      const overridden = data.matrix.find((m) => m.role === role)?.overridden.includes(permission)
                      const locked = isLocked(role, permission)
                      const label = `${permissionLabel(permission)} for ${ROLE_LABELS[role]}`
                      return (
                        <td key={role} className="px-2 py-2 text-center">
                          {data.can.manageRoles && !locked ? (
                            <span className="inline-flex items-center gap-1">
                              <Switch className="cursor-pointer" checked={allowed} disabled={busy} aria-label={label} onCheckedChange={(v) => toggle(role, permission, v)} />
                              {overridden && <span className="size-1.5 rounded-full bg-amber-500" title="Overridden for your company" aria-label="Overridden" />}
                            </span>
                          ) : (
                            <span aria-label={`${label}: ${allowed ? "allowed" : "denied"}`} className={cn("inline-flex items-center gap-1", allowed ? "text-primary" : "text-muted-foreground/50")}>
                              {locked ? <Lock className="size-3.5" aria-hidden="true" /> : null}
                              {allowed ? "✓" : "–"}
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              }),
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}

async function fetchTeam(): Promise<Loaded<TeamData>> {
  const res = await requestJson<TeamData>("/api/kulsan/team", undefined, UNAVAILABLE)
  return res.ok ? { status: "ready", data: res.data } : { status: "error", message: res.message }
}

export default function TeamPage() {
  usePageTitle("Team & people")
  const [state, setState] = useState<Loaded<TeamData>>({ status: "loading" })
  const [inviteOpen, setInviteOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(async () => setState(await fetchTeam()), [])

  useEffect(() => {
    let cancelled = false
    fetchTeam().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const data = state.status === "ready" ? state.data : null
  const openMember = data?.members.find((m) => m.id === openId) ?? null

  return (
    <div className="space-y-6">
      <PageHeader title="Team & people" description="Members of your company, their role in KULSAN and what each role can do.">
        {data?.can.invite && (
          <Button className="w-full cursor-pointer sm:w-auto" onClick={() => setInviteOpen(true)}>
            <MailPlus className="size-4" aria-hidden="true" />
            Invite a colleague
          </Button>
        )}
      </PageHeader>

      {state.status === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the team…
        </p>
      )}
      {state.status === "error" && <StateCard icon={UsersRound} message={state.message} />}

      {data && (
        <Tabs defaultValue="people">
          <TabsList>
            <TabsTrigger value="people" className="cursor-pointer">
              <UsersRound className="size-4" aria-hidden="true" />
              People ({data.members.length + data.invitations.length})
            </TabsTrigger>
            <TabsTrigger value="roles" className="cursor-pointer">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Roles & permissions
            </TabsTrigger>
          </TabsList>
          <TabsContent value="people" className="mt-4">
            <PeopleTab data={data} onOpen={(m) => setOpenId(m.id)} onDone={load} />
          </TabsContent>
          <TabsContent value="roles" className="mt-4">
            <RolesTab data={data} onMatrix={(matrix) => setState({ status: "ready", data: { ...data, matrix } })} />
          </TabsContent>
        </Tabs>
      )}

      {data && <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} allowAdmin={data.can.manageRoles} onDone={load} />}
      {data && openMember && <MemberSheet key={openMember.id} member={openMember} data={data} onClose={() => setOpenId(null)} onDone={load} />}
    </div>
  )
}
