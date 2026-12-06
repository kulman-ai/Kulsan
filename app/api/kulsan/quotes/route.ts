import { NextResponse } from "next/server"
import { z } from "zod"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { can } from "@/lib/kulsan/permissions"
import { createQuote, listQuotes } from "@/lib/kulsan/quotes"

const createSchema = z.object({
  reference: z.string().trim().min(1).max(60),
  customerName: z.string().trim().min(1).max(120),
  amountExclTax: z.coerce.number().positive().max(1e11),
  directCost: z.coerce.number().min(0).max(1e11),
})

export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!can(context.ctx, "quotes.view")) return NextResponse.json({ code: "forbidden", error: "Your role cannot see the quote check." }, { status: 403 })
    return NextResponse.json(await listQuotes(context.ctx))
  } catch (error) {
    console.error("[kulsan] list quotes failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The quote check is not available right now. Try again in a moment." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!can(context.ctx, "quotes.create")) return NextResponse.json({ code: "forbidden", error: "Your role cannot add quotes." }, { status: 403 })
    const parsed = createSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "A quote needs a reference, a customer, an amount above 0 and a direct cost of 0 or more." }, { status: 400 })
    const quote = await createQuote(context.ctx, parsed.data)
    return NextResponse.json({ quote }, { status: 201 })
  } catch (error) {
    console.error("[kulsan] create quote failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The quote could not be saved. Try again in a moment." }, { status: 500 })
  }
}
