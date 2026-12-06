import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { KULSAN_ROLES } from "@/lib/kulsan/permissions"
import { TeamError, updateMember } from "@/lib/kulsan/team"

const patchSchema = z
  .object({
    role: z.enum(KULSAN_ROLES).optional(),
    status: z.enum(["active", "suspended"]).optional(),
    jobTitle: z.string().trim().max(120).nullable().optional(),
    department: z.string().trim().max(120).nullable().optional(),
  })
  .refine((p) => Object.values(p).some((v) => v !== undefined))

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "This person is not in your company." }, { status: 404 })
    const parsed = patchSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "Nothing valid to update." }, { status: 400 })
    await updateMember(context.ctx, id, parsed.data)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof TeamError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] member update failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The change could not be saved. Try again in a moment." }, { status: 500 })
  }
}
