import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext, KnowledgeError, listVersions } from "@/lib/kulsan/knowledge"

export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "This card does not exist anymore." }, { status: 404 })
    return NextResponse.json({ versions: await listVersions(context.ctx, id) })
  } catch (error) {
    if (error instanceof KnowledgeError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] versions failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The history is not available right now. Try again in a moment." }, { status: 500 })
  }
}
