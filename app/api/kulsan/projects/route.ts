import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { createProject } from "@/lib/kulsan/conversations"
import { withKulsan } from "@/lib/kulsan/conversations-http"

const bodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullish(),
})

export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "A project needs a name." }, { status: 400 })
  return withKulsan(async (ctx) => NextResponse.json({ project: await createProject(ctx, parsed.data) }, { status: 201 }))
}
