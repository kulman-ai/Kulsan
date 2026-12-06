import { NextResponse } from "next/server"
import { z } from "zod"
import { AgentSettingsError, listAgents, setAgentEnabled } from "@/lib/kulsan/agents-store"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { can } from "@/lib/kulsan/permissions"

const patchSchema = z.object({ id: z.string().min(1).max(40), enabled: z.boolean() })

export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!can(context.ctx, "agents.view")) return NextResponse.json({ code: "forbidden", error: "Your role cannot see the agents." }, { status: 403 })
    const agents = await listAgents(context.ctx)
    return NextResponse.json({ agents, canConfigure: can(context.ctx, "agents.configure") })
  } catch (error) {
    console.error("[kulsan] list agents failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The agents are not available right now. Try again in a moment." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const parsed = patchSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "Choose an agent and a state." }, { status: 400 })
    const result = await setAgentEnabled(context.ctx, parsed.data.id, parsed.data.enabled)
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof AgentSettingsError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] toggle agent failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The change could not be saved. Try again in a moment." }, { status: 500 })
  }
}
