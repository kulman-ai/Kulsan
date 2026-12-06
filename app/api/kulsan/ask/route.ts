import { NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth"
import { isOfflineDev } from "@/lib/dev/offline-mode"
import { checkRateLimit } from "@/lib/rate-limit"
import { AgentError, askKulsan, llmConfig, routeKulsanQuestion } from "@/lib/kulsan/agent"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { can } from "@/lib/kulsan/permissions"
import type { AskMode, LeaderAnswer } from "@/lib/kulsan/types"

const ASK_RATE_LIMIT = { max: 30, windowMs: 15 * 60 * 1000 }

const bodySchema = z.object({
  message: z.string().max(8000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(20000) }))
    .max(100)
    .default([]),
  attachments: z.array(z.string().max(255)).max(10).default([]),
  skill: z.enum(["document-tool", "share-method", "check-quote", "ask-memory"]).optional(),
  mode: z.enum(["employee", "leader", "auto"]).default("employee"),
})

export async function POST(request: Request) {
  const session = await getCurrentUser()
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  if (isOfflineDev()) return NextResponse.json({ code: "offline", error: "The AI is not configured" }, { status: 503 })
  const config = llmConfig()
  if (!config) return NextResponse.json({ code: "not_configured", error: "The AI is not configured" }, { status: 503 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success || (!parsed.data.message.trim() && parsed.data.attachments.length === 0)) {
    return NextResponse.json({ error: "Write a message or attach a file." }, { status: 400 })
  }

  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const { mode, ...input } = parsed.data
    if (!can(context.ctx, "conversations.create")) {
      return NextResponse.json({ code: "forbidden", error: "Your role cannot use My Kulsan." }, { status: 403 })
    }
    if (mode === "leader" && !can(context.ctx, "strategy.use")) {
      return NextResponse.json({ code: "forbidden", error: "The leader assistant is reserved to roles with strategy access." }, { status: 403 })
    }

    const limit = await checkRateLimit(`kulsan-ask:user:${context.ctx.userId}`, ASK_RATE_LIMIT)
    if (!limit.allowed) {
      return NextResponse.json(
        { code: "rate_limited", error: `You sent a lot of messages. Try again in ${Math.ceil((limit.retryAfterSeconds ?? 60) / 60)} min.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds ?? 60) } },
      )
    }

    let routedMode: AskMode = mode === "auto" ? "employee" : mode
    if (mode === "auto" && !input.skill && input.message.trim() && can(context.ctx, "strategy.use")) {
      routedMode = await routeKulsanQuestion(config, input)
    }
    const answer = await askKulsan(context.ctx, { ...input, mode: routedMode })
    if (mode === "leader") {
      const leader: LeaderAnswer = { message: answer.message, sources: answer.sources, missingData: answer.missingData ?? [], actions: answer.actions ?? [], harnessVersion: answer.harnessVersion }
      return NextResponse.json(leader)
    }
    return NextResponse.json(answer)
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ code: error.status === 503 ? "not_configured" : "llm_error", error: error.message }, { status: error.status })
    }
    console.error("[kulsan] ask failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "My Kulsan could not answer right now. Try again in a moment." }, { status: 500 })
  }
}
