import { NextResponse } from "next/server"
import { getDashboard } from "@/lib/kulsan/dashboard"
import { getKulsanContext } from "@/lib/kulsan/knowledge"

export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    return NextResponse.json(await getDashboard(context.ctx))
  } catch (error) {
    console.error("[kulsan] dashboard failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The dashboard is not available right now. Try again in a moment." }, { status: 500 })
  }
}
