import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { approveRule, HarnessError } from "@/lib/kulsan/harness"
import { getKulsanContext } from "@/lib/kulsan/knowledge"

const bodySchema = z.object({ revision: z.number().int().min(1) })

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "This rule does not exist anymore." }, { status: 404 })
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "This rule changed, reload it." }, { status: 400 })
    const rule = await approveRule(context.ctx, id, parsed.data.revision)
    return NextResponse.json({ rule })
  } catch (error) {
    if (error instanceof HarnessError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] approve rule failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The decision could not be saved. Try again in a moment." }, { status: 500 })
  }
}
