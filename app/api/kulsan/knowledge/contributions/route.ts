import { NextResponse } from "next/server"
import { getKulsanContext, KnowledgeError, listContributions } from "@/lib/kulsan/knowledge"

export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    return NextResponse.json({ items: await listContributions(context.ctx) })
  } catch (error) {
    if (error instanceof KnowledgeError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] contributions failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "Your contributions are not available right now. Try again in a moment." }, { status: 500 })
  }
}
