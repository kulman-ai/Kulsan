import { NextResponse } from "next/server"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { can } from "@/lib/kulsan/permissions"
import { getTeam, TeamError } from "@/lib/kulsan/team"

export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const team = await getTeam(context.ctx)
    const ctx = context.ctx
    return NextResponse.json({
      ...team,
      me: { id: ctx.userId, role: ctx.access.role },
      can: {
        invite: can(ctx, "users.invite"),
        edit: can(ctx, "users.edit"),
        suspend: can(ctx, "users.suspend"),
        manageRoles: can(ctx, "roles.manage"),
      },
    })
  } catch (error) {
    if (error instanceof TeamError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] team failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The team is not available right now. Try again in a moment." }, { status: 500 })
  }
}
