export function retiredFinanceRule() {
  return Response.json({ error: "Financial rules are now managed in Odoo." }, { status: 410 })
}
