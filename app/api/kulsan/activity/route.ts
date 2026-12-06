import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { ActivityError, listActivity } from "@/lib/kulsan/activity"
import { ACTIVITY_TYPES } from "@/lib/kulsan/activity-meta"
import { getKulsanContext } from "@/lib/kulsan/knowledge"

const querySchema = z.object({
  type: z.enum(ACTIVITY_TYPES).optional(),
  member: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
})

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const parsed = querySchema.safeParse({ type: params.get("type") || undefined, member: params.get("member") || undefined, page: params.get("page") ?? undefined })
  if (!parsed.success) return NextResponse.json({ error: "A filter is not valid." }, { status: 400 })
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    return NextResponse.json(await listActivity(context.ctx, parsed.data))
  } catch (error) {
    if (error instanceof ActivityError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] activity failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The activity journal is not available right now. Try again in a moment." }, { status: 500 })
  }
}
