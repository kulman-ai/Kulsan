import { NextResponse } from "next/server"
import { z } from "zod"
import { HarnessError, listRules, proposeRule } from "@/lib/kulsan/harness"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { can } from "@/lib/kulsan/permissions"
import { RULE_KEYS } from "@/lib/kulsan/rules"

const UNAVAILABLE = "The company rules are not available right now. Try again in a moment."

const proposeSchema = z.object({
  key: z.enum(RULE_KEYS),
  label: z.string().trim().min(1).max(120),
  value: z.coerce.number().min(0).max(100),
  justification: z.string().trim().min(1).max(2000),
})

export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!can(context.ctx, "harness.view")) return NextResponse.json({ code: "forbidden", error: "Your role cannot see the company rules." }, { status: 403 })
    const rules = await listRules(context.ctx)
    return NextResponse.json({ ...rules, canApprove: can(context.ctx, "harness.approve"), canPropose: can(context.ctx, "harness.propose") })
  } catch (error) {
    console.error("[kulsan] list rules failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: UNAVAILABLE }, { status: 500 })
  }
}

/** A pending rule has no effect until approved (RM6); proposing still needs harness.propose. */
export async function POST(request: Request) {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const parsed = proposeSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "A rule needs a label, a value between 0 and 100 % and a justification." }, { status: 400 })
    const rule = await proposeRule(context.ctx, parsed.data)
    return NextResponse.json({ rule }, { status: 201 })
  } catch (error) {
    if (error instanceof HarnessError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] propose rule failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The rule could not be saved. Try again in a moment." }, { status: 500 })
  }
}
