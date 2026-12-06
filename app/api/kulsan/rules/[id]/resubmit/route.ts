import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { HarnessError, resubmitRule } from "@/lib/kulsan/harness"
import { getKulsanContext } from "@/lib/kulsan/knowledge"

const bodySchema = z.object({
  label: z.string().trim().min(1).max(120),
  value: z.coerce.number().min(0).max(100),
  justification: z.string().trim().min(1).max(2000),
})

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "This rule does not exist anymore." }, { status: 404 })
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "A rule needs a label, a value between 0 and 100 % and a justification." }, { status: 400 })
    const rule = await resubmitRule(context.ctx, id, parsed.data)
    return NextResponse.json({ rule })
  } catch (error) {
    if (error instanceof HarnessError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] resubmit rule failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The rule could not be saved. Try again in a moment." }, { status: 500 })
  }
}
