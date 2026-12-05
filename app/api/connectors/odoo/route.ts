import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { OdooError, connectOdoo } from "@/lib/connectors/odoo"
import { deleteOdooConnection, saveOdooConnection } from "@/lib/connectors/odoo-store"

const ConnectBody = z.object({
  url: z.string().min(1).max(300),
  db: z.string().max(120).default(""),
  username: z.string().max(200).default(""),
  apiKey: z.string().min(1).max(500),
})

/** POST /api/connectors/odoo: checks the credentials against Odoo, then stores them encrypted. */
export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const limit = await checkRateLimit(`odoo-connect:${user.userId}`, { max: 10, windowMs: 15 * 60 * 1000 })
  if (!limit.allowed) {
    return NextResponse.json({ error: `Too many attempts. Try again in ${Math.ceil((limit.retryAfterSeconds ?? 60) / 60)} min.` }, { status: 429 })
  }

  const parsed = ConnectBody.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Fill in the Odoo address and the API key." }, { status: 400 })

  try {
    const session = await connectOdoo(parsed.data)
    await saveOdooConnection(user.userId, session)
    return NextResponse.json({ success: true, label: session.company ?? new URL(session.url).host })
  } catch (error) {
    if (error instanceof OdooError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[connectors/odoo] connect failed", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Could not connect to Odoo. Try again." }, { status: 500 })
  }
}

export async function DELETE() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const deleted = await deleteOdooConnection(user.userId)
  if (!deleted) return NextResponse.json({ error: "Connection not found" }, { status: 404 })
  return NextResponse.json({ success: true })
}
