import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { revokeInvitation, TeamError } from "@/lib/kulsan/team"

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "This invitation does not exist anymore." }, { status: 404 })
    await revokeInvitation(context.ctx, id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof TeamError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] revoke invitation failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The invitation could not be revoked. Try again in a moment." }, { status: 500 })
  }
}
