import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext, KnowledgeError, setKnowledgeArchived } from "@/lib/kulsan/knowledge"

const bodySchema = z.object({ archived: z.boolean() })

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "This card does not exist anymore." }, { status: 404 })
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "Say whether to archive or restore the card." }, { status: 400 })
    await setKnowledgeArchived(context.ctx, id, parsed.data.archived)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof KnowledgeError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] archive failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The card could not be changed. Try again in a moment." }, { status: 500 })
  }
}
