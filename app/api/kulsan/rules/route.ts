import { OdooError, readOdooFinancePolicy } from "@/lib/connectors/odoo"
import { loadOdooSession } from "@/lib/connectors/odoo-store"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { can } from "@/lib/kulsan/permissions"

export { retiredFinanceRule as POST } from "./retired"

export async function GET() {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return Response.json({ code: context.code, error: context.error }, { status: context.status })
    if (!can(context.ctx, "harness.view")) return Response.json({ error: "Your role cannot view the company policy." }, { status: 403 })
    const session = await loadOdooSession(context.ctx.userId)
    if (!session) return Response.json({ error: "Connect Odoo to view the company margin policy." }, { status: 409 })
    const { company, minimum, target, maximum, version } = await readOdooFinancePolicy(session)
    return Response.json({ company, minimum, target, maximum, version })
  } catch (error) {
    if (error instanceof OdooError) return Response.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] Odoo policy read failed:", error instanceof Error ? error.name : "unknown")
    return Response.json({ error: "The margin policy could not be read from Odoo." }, { status: 500 })
  }
}
