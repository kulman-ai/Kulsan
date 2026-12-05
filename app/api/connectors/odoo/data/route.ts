import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/server"
import { ODOO_RESOURCES, OdooError, readOdoo, type OdooResource } from "@/lib/connectors/odoo"
import { loadOdooSession } from "@/lib/connectors/odoo-store"

export const dynamic = "force-dynamic"

/** GET /api/connectors/odoo/data?resource=customers|quotes|invoices|products&limit=50 (read-only). */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const resource = request.nextUrl.searchParams.get("resource") ?? "customers"
  if (!Object.hasOwn(ODOO_RESOURCES, resource)) {
    return NextResponse.json({ error: `Unknown resource. Use one of: ${Object.keys(ODOO_RESOURCES).join(", ")}` }, { status: 400 })
  }
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit")) || 50, 1), 200)

  const session = await loadOdooSession(user.userId).catch(() => null)
  if (!session) return NextResponse.json({ error: "Odoo is not connected.", code: "not_connected" }, { status: 404 })

  try {
    const rows = await readOdoo(session, resource as OdooResource, limit)
    return NextResponse.json({ resource, fields: ODOO_RESOURCES[resource as OdooResource].fields, rows })
  } catch (error) {
    if (error instanceof OdooError) {
      const address = URL.parse(session.url)
      const origin = address?.protocol === "https:" ? address.origin : undefined
      return NextResponse.json(
        { error: error.message, code: error.code, origin },
        { status: error.status, headers: { "Cache-Control": "private, no-store" } },
      )
    }
    console.error("[connectors/odoo] read failed", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Could not read Odoo. Try again." }, { status: 500 })
  }
}
