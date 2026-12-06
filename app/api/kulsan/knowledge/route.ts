import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getKulsanContext, KnowledgeError, listCompanyKnowledge } from "@/lib/kulsan/knowledge"

const querySchema = z.object({ q: z.string().max(300).default("") })

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse({ q: request.nextUrl.searchParams.get("q") ?? undefined })
  if (!parsed.success) return NextResponse.json({ error: "The search is too long." }, { status: 400 })
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const items = await listCompanyKnowledge(context.ctx, parsed.data.q)
    return NextResponse.json({ items })
  } catch (error) {
    if (error instanceof KnowledgeError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] list knowledge failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The company memory is not available right now. Try again in a moment." }, { status: 500 })
  }
}
