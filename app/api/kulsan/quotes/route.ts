export function GET() {
  return Response.json({ error: "Quote checks are now available in My Kulsan using Odoo." }, { status: 410 })
}

export const POST = GET
