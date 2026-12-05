import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext, KnowledgeError, validateKnowledge } from "@/lib/kulsan/knowledge"

const idSchema = z.string().uuid()

export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "This card does not exist anymore." }, { status: 404 })
    const item = await validateKnowledge(context.ctx, id)
    return NextResponse.json({ item })
  } catch (error) {
    if (error instanceof KnowledgeError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] validate failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The card could not be shared. Try again in a moment." }, { status: 500 })
  }
}
