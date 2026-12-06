import { NextResponse } from "next/server"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { PERMISSIONS } from "@/lib/kulsan/permissions"

/** Role and effective permissions of the signed-in member, used to hide navigation; every route checks again. */
export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    const { role, isPlatformAdmin, permissions } = context.ctx.access
    return NextResponse.json({ role, isPlatformAdmin, permissions: isPlatformAdmin ? PERMISSIONS : [...permissions] })
  } catch (error) {
    console.error("[kulsan] access failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "Your access could not be loaded. Try again in a moment." }, { status: 500 })
  }
}
