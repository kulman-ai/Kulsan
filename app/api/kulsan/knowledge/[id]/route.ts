import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { deleteProposed, getKulsanContext, KnowledgeError, updateKnowledge } from "@/lib/kulsan/knowledge"
import { KNOWLEDGE_CATEGORIES, KNOWLEDGE_VISIBILITIES } from "@/lib/kulsan/knowledge-meta"

const idSchema = z.string().uuid()
const patchSchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(4000),
  category: z.enum(KNOWLEDGE_CATEGORIES).optional(),
  visibility: z.enum(KNOWLEDGE_VISIBILITIES).optional(),
})

function failure(error: unknown) {
  if (error instanceof KnowledgeError) return NextResponse.json({ error: error.message }, { status: error.status })
  console.error("[kulsan] knowledge update failed:", error instanceof Error ? error.message : "unknown")
  return NextResponse.json({ error: "The card could not be saved. Try again in a moment." }, { status: 500 })
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "This card does not exist anymore." }, { status: 404 })
    const parsed = patchSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "A card needs a title and a content." }, { status: 400 })
    const item = await updateKnowledge(context.ctx, id, parsed.data)
    return NextResponse.json({ item })
  } catch (error) {
    return failure(error)
  }
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "This card does not exist anymore." }, { status: 404 })
    await deleteProposed(context.ctx, id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return failure(error)
  }
}
