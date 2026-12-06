import { NextResponse } from "next/server"
import { z } from "zod"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { KULSAN_ROLES, PERMISSIONS, type Permission } from "@/lib/kulsan/permissions"
import { setRolePermission, TeamError } from "@/lib/kulsan/team"

const bodySchema = z.object({
  role: z.enum(KULSAN_ROLES),
  permission: z.string().refine((p): p is Permission => (PERMISSIONS as readonly string[]).includes(p)),
  allowed: z.boolean().nullable(),
})

export async function PUT(request: Request) {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "Unknown role or permission." }, { status: 400 })
    const matrix = await setRolePermission(context.ctx, parsed.data.role, parsed.data.permission as Permission, parsed.data.allowed)
    return NextResponse.json({ matrix })
  } catch (error) {
    if (error instanceof TeamError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] permission update failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The permission could not be saved. Try again in a moment." }, { status: 500 })
  }
}
