import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext, KnowledgeError, listCompanyKnowledge } from "@/lib/kulsan/knowledge"
import { KNOWLEDGE_CATEGORIES, KNOWLEDGE_VISIBILITIES } from "@/lib/kulsan/knowledge-meta"
import { can } from "@/lib/kulsan/permissions"

const querySchema = z.object({
  q: z.string().max(300).default(""),
  category: z.enum(KNOWLEDGE_CATEGORIES).optional(),
  visibility: z.enum(KNOWLEDGE_VISIBILITIES).optional(),
  archived: z.enum(["0", "1"]).optional(),
})

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const parsed = querySchema.safeParse({
    q: params.get("q") ?? undefined,
    category: params.get("category") || undefined,
    visibility: params.get("visibility") || undefined,
    archived: params.get("archived") ?? undefined,
  })
  if (!parsed.success) return NextResponse.json({ error: "The search or a filter is not valid." }, { status: 400 })
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const { q, category, visibility, archived } = parsed.data
    const items = await listCompanyKnowledge(context.ctx, { query: q, category, visibility, archived: archived === "1" })
    return NextResponse.json({
      items,
      canEdit: can(context.ctx, "knowledge.edit"),
      canArchive: can(context.ctx, "knowledge.delete"),
      canSeeHistory: can(context.ctx, "knowledge.view"),
    })
  } catch (error) {
    if (error instanceof KnowledgeError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] list knowledge failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The company memory is not available right now. Try again in a moment." }, { status: 500 })
  }
}
