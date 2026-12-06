import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { deleteConversation, getConversation, updateConversation } from "@/lib/kulsan/conversations"
import { uuid, withKulsan } from "@/lib/kulsan/conversations-http"

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  projectId: uuid.nullable().optional(),
})

type Params = { params: Promise<{ id: string }> }
const notFound = () => NextResponse.json({ error: "Conversation not found." }, { status: 404 })

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params
  if (!uuid.safeParse(id).success) return notFound()
  return withKulsan(async (ctx) => NextResponse.json(await getConversation(ctx, id)))
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const { id } = await params
  if (!uuid.safeParse(id).success) return notFound()
  const parsed = patchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Give a title or a project." }, { status: 400 })
  return withKulsan(async (ctx) => {
    await updateConversation(ctx, id, parsed.data)
    return NextResponse.json({ ok: true })
  })
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params
  if (!uuid.safeParse(id).success) return notFound()
  return withKulsan(async (ctx) => {
    await deleteConversation(ctx, id)
    return NextResponse.json({ ok: true })
  }, "conversations.delete")
}
