import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { resendInvitation, TeamError } from "@/lib/kulsan/team"

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "This invitation does not exist anymore." }, { status: 404 })
    const { emailSent } = await resendInvitation(context.ctx, id, request.nextUrl.origin)
    return NextResponse.json({ ok: true, emailSent })
  } catch (error) {
    if (error instanceof TeamError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] resend invitation failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The invitation could not be resent. Try again in a moment." }, { status: 500 })
  }
}
