import { NextResponse, type NextRequest } from "next/server"
import { chatContextInfo, listConversations, listProjects } from "@/lib/kulsan/conversations"
import { withKulsan } from "@/lib/kulsan/conversations-http"

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.slice(0, 100)
  return withKulsan(async (ctx) => {
    const [conversations, projects, me] = await Promise.all([listConversations(ctx, q ?? undefined), listProjects(ctx), chatContextInfo(ctx)])
    return NextResponse.json({ conversations, projects, me })
  })
}
