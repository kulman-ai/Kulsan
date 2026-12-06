import { NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth"
import { isOfflineDev } from "@/lib/dev/offline-mode"
import { checkRateLimit } from "@/lib/rate-limit"
import { AgentError, askKulsan, checkOdooQuoteAmounts, llmConfig, routeKulsanQuestion } from "@/lib/kulsan/agent"
import { enabledAgentIds } from "@/lib/kulsan/agents-store"
import { agentsUsed, ConversationError, saveExchange } from "@/lib/kulsan/conversations"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { can } from "@/lib/kulsan/permissions"
import { parseQuoteAmounts } from "@/lib/kulsan/quote-amounts"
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
  conversationId: z.string().uuid().optional(),
})

export async function POST(request: Request) {
  const session = await getCurrentUser()
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  if (isOfflineDev()) return NextResponse.json({ code: "offline", error: "The AI is not configured" }, { status: 503 })
  const config = llmConfig()

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success || (!parsed.data.message.trim() && parsed.data.attachments.length === 0)) {
    return NextResponse.json({ error: "Write a message or attach a file." }, { status: 400 })
  }

  const { skill, message } = parsed.data
  const amounts = !skill || skill === "check-quote" ? parseQuoteAmounts(message) : null
  if (!config && !amounts) return NextResponse.json({ code: "not_configured", error: "The AI is not configured" }, { status: 503 })

  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const { mode, conversationId, ...input } = parsed.data
    if (!can(context.ctx, "conversations.create")) {
      return NextResponse.json({ code: "forbidden", error: "Your role cannot use My Kulsan." }, { status: 403 })
    }
    const enabledAgents = await enabledAgentIds(context.ctx.companyId)
    if (mode === "leader" && !enabledAgents.has("executive")) {
      return NextResponse.json({ code: "forbidden", error: "The Executive agent is turned off for this company." }, { status: 403 })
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
    let finance = false
    if (config && !amounts && mode === "auto" && input.message.trim() && (!input.skill || input.skill === "ask-memory")) {
      const route = await routeKulsanQuestion(config, input, { companyId: context.ctx.companyId, userId: context.ctx.userId })
      finance = route.financial
      if (!input.skill && route.strategic && can(context.ctx, "strategy.use") && enabledAgents.has("executive")) routedMode = "leader"
    }
    const fullAnswer = amounts
      ? await checkOdooQuoteAmounts(context.ctx, amounts, enabledAgents.has("quote"))
      : await askKulsan(context.ctx, { ...input, mode: routedMode, finance })
    const { toolsUsed: _toolsUsed, ...answer } = fullAnswer
    const agents = agentsUsed(fullAnswer, { mode: routedMode })
    let savedId: string | undefined
    try {
      savedId = await saveExchange(context.ctx, { conversationId, userText: input.message, answer, agents })
    } catch (error) {
      if (error instanceof ConversationError) return NextResponse.json({ code: "conversation_missing", error: error.message }, { status: error.status })
      console.error("[kulsan] save exchange failed:", error instanceof Error ? error.message : "unknown")
    }
    const extra = { agents, conversationId: savedId }
    if (mode === "leader") {
      const leader: LeaderAnswer = { message: answer.message, sources: answer.sources, missingData: answer.missingData ?? [], actions: answer.actions ?? [], harnessVersion: answer.harnessVersion, trace: answer.trace, docs: answer.docs, charts: answer.charts }
      return NextResponse.json({ ...leader, ...extra })
    }
    return NextResponse.json({ ...answer, ...extra })
  } catch (error) {
    if (error instanceof AgentError) {
      return NextResponse.json({ code: error.status === 503 ? "not_configured" : "llm_error", error: error.message }, { status: error.status })
    }
    console.error("[kulsan] ask failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "My Kulsan could not answer right now. Try again in a moment." }, { status: 500 })
  }
}
