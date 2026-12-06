import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { deleteProject, updateProject } from "@/lib/kulsan/conversations"
import { uuid, withKulsan } from "@/lib/kulsan/conversations-http"

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).nullish(),
})

type Params = { params: Promise<{ id: string }> }
const notFound = () => NextResponse.json({ error: "Project not found." }, { status: 404 })

export async function PATCH(request: NextRequest, { params }: Params) {
  const { id } = await params
  if (!uuid.safeParse(id).success) return notFound()
  const parsed = patchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "A project needs a name." }, { status: 400 })
  return withKulsan(async (ctx) => {
    await updateProject(ctx, id, parsed.data)
    return NextResponse.json({ ok: true })
  })
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params
  if (!uuid.safeParse(id).success) return notFound()
  return withKulsan(async (ctx) => {
    await deleteProject(ctx, id)
    return NextResponse.json({ ok: true })
  })
}
