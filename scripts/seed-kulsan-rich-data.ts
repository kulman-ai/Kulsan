// Fills the "Atelier Morel" demo company with fictional knowledge cards and business rules,
// moves its people to @kulsan.com addresses and, with --odoo-host=<host>, reuses the Odoo connection to that host for the admin.
import { and, eq, like, sql } from "drizzle-orm"
import { db } from "../db"
import { companies, harnessRules, knowledgeItems, oauthConnections, users } from "../db/schema"

type Card = [title: string, content: string, kind: string, category: string, visibility?: string, status?: "validated" | "proposed"]
const CARDS: Card[] = [
  ["Quote approval path", "Any quote above 15,000 € excl. VAT is reviewed by Claire before it is sent. Above 40,000 €, Marc signs it.", "rule", "sales"],
  ["Standard payment terms", "Payment at 30 days end of month. New customers pay a 30 % deposit on order, the balance on delivery.", "rule", "finance"],
  ["Late payment reminders", "Day +5 after due date: polite email. Day +15: phone call from accounting. Day +30: formal notice signed by Marc.", "method", "finance", "department"],
  ["Oak supplier lead time", "Scierie Vasseur delivers solid oak in 10 working days, 15 in August. Order before Thursday noon for next-week cutting.", "figure", "operations"],
  ["Workshop hourly rate", "Cabinetmaker hour billed 62 € excl. VAT, finishing hour 54 €, on-site installation 70 € plus travel.", "figure", "sales"],
  ["Travel costs", "Installation trips: 0.60 € per km from the workshop in Lille, free within 15 km.", "rule", "sales"],
  ["Kitchen project checklist", "1. Site measurement 2. 3D plan validated by the customer 3. Deposit received 4. Material order 5. Production slot 6. Installation date confirmed 48 h before.", "method", "operations"],
  ["Varnish reference", "Interior furniture: water-based matt varnish Blanchon 2 coats. Kitchen worktops: hard wax oil, 3 coats, 24 h between coats.", "tool", "operations"],
  ["Defect on delivered furniture", "Photograph the defect, open a ticket in the after-sales sheet, propose a visit within 5 working days. Repairs under 300 € are approved by Claire without Marc.", "workaround", "operations"],
  ["Sample policy", "Wood samples are free up to 3 per customer, then 15 € each, deducted from the order if signed within 2 months.", "rule", "sales"],
  ["Monthly closing", "Accounting closes the month on the 5th: supplier invoices entered, bank reconciled, unpaid list sent to Marc.", "method", "finance", "department"],
  ["VAT on renovation work", "Installation in homes over 2 years old: 10 % VAT with the customer's signed certificate, otherwise 20 %.", "rule", "finance"],
  ["Onboarding a new employee", "Day 1: safety tour of the workshop and machine authorisations. Week 1: shadowing a cabinetmaker. Accounts created by Nadia.", "method", "hr"],
  ["Machine safety", "Nobody uses the panel saw or the spindle moulder alone before a signed authorisation. Interns never use them.", "rule", "hr"],
  ["Leave requests", "Leave is requested at least 3 weeks ahead in the shared calendar; no more than 2 workshop people off at the same time.", "rule", "hr"],
  ["Customer file naming", "Folders are named YEAR-CUSTOMER-PROJECT, for example 2026-DUPONT-KITCHEN, with subfolders Plans, Quotes, Invoices, Photos.", "method", "documents"],
  ["Contract template", "Use the 2026 sales terms template (v3). Any change to the warranty clause needs Marc's approval.", "tool", "documents"],
  ["Warranty", "Structural warranty 10 years on solid wood furniture, 2 years on hardware and finishes.", "figure", "sales"],
  ["Average margin by product", "Kitchens 38 %, dressing rooms 41 %, tables 45 %, small repairs 28 % (2025 figures).", "figure", "management", "department"],
  ["Big customer: Hôtel des Flandres", "Framework agreement until 2027: 8 % discount on all orders, payment at 45 days. Contact goes through Marc only.", "rule", "sales", "department"],
  ["Lost tool insurance", "Tools lost on site are declared within 48 h to Sophie for the insurance claim; keep the purchase invoice.", "workaround", "finance"],
  ["Idea: weekly workshop huddle", "A 15-minute Monday meeting to share the week's installations would avoid double booking of the van.", "improvement", "operations", "company", "proposed"],
  ["Waste wood recycling", "Offcuts over 40 cm go to the reuse shelf; the rest is collected every second Friday by Recyclbois.", "method", "operations"],
  ["Strategic goal 2027", "Grow the hotel and restaurant segment to 30 % of revenue, without hiring more than 2 people.", "figure", "management", "private"],
]

// Cards written by a given person: department cards are seen by their department, private ones only by them.
type OwnedCard = [author: "leo" | "sophie" | "claire" | "marc" | "nadia", title: string, content: string, kind: string, category: string, visibility: "department" | "private"]
const OWNED: OwnedCard[] = [
  ["leo", "Showroom visit script", "Greet, ask the room and budget, show the 3 oak finishes, book a site measurement before the customer leaves.", "method", "sales", "department"],
  ["leo", "Sales objections cheat sheet", "Too expensive: show the 10-year warranty. Too long: offer the 6-week standard range. Not sure: offer a free sample.", "method", "sales", "department"],
  ["leo", "Lead follow-up rhythm", "Call back 2 days after the showroom visit, email the quote within 5 days, last reminder at day 15.", "method", "sales", "department"],
  ["leo", "Trade fair checklist", "Bring 20 samples, the tablet with the 3D catalogue, 200 brochures and the card reader.", "tool", "sales", "department"],
  ["leo", "My notes: Dupont kitchen", "Customer wants walnut handles, island 2.40 m, installation after 15 March. Asked for a 5 % discount, not promised.", "figure", "sales", "private"],
  ["sophie", "Supplier invoice checks", "Match each invoice with the delivery note and the order; above 2,000 € Claire validates before payment.", "method", "finance", "department"],
  ["sophie", "Bank reconciliation", "Every Monday: import statements, match payments, flag unknown lines to Claire.", "method", "finance", "department"],
  ["sophie", "Expense report rules", "Receipts within 30 days, meals capped at 20 € per person, fuel refunded only for company trips.", "rule", "finance", "department"],
  ["sophie", "Accounting software shortcuts", "Ctrl+E to enter a supplier invoice, Ctrl+R for reconciliation, export the unpaid list from Reports > Customers.", "tool", "finance", "department"],
  ["sophie", "My to-check list", "Credit note for Hôtel des Flandres invoice 2026-118; call the insurance about the van claim.", "workaround", "finance", "private"],
  ["claire", "Cash forecast method", "Rolling 13-week forecast updated on Fridays: signed quotes x deposit rate, minus payroll and supplier commitments.", "method", "finance", "department"],
  ["claire", "Credit limit by customer", "New customers: 5,000 € without deposit maximum. Regular customers: up to 20,000 €. Hotels: 40,000 €.", "figure", "finance", "department"],
  ["claire", "Quarterly VAT return", "Prepared by Sophie on the 10th, reviewed by Claire, filed before the 19th.", "method", "finance", "department"],
  ["claire", "Approval notes 2026", "Approved 3 discounts above 12 % this year, all for repeat hotel customers.", "figure", "management", "private"],
  ["marc", "Pricing strategy 2027", "Raise standard prices by 4 % in January, keep hotel framework prices until contracts renew.", "rule", "management", "department"],
  ["marc", "Hiring plan", "One cabinetmaker in March, one apprentice in September. Budget 2 people maximum.", "figure", "management", "department"],
  ["marc", "Board meeting summary Q3", "Revenue +11 %, margin 39 %, hotel segment 24 % of revenue, cash covers 3.5 months.", "figure", "management", "department"],
  ["marc", "Negotiation notes: Hôtel des Flandres", "They will ask for 10 % at renewal; walk-away point 9 % with payment at 30 days.", "figure", "management", "private"],
  ["nadia", "IT accounts and access", "New staff get email, chat and KULSAN on day 1; accounts are suspended the day someone leaves.", "method", "operations", "department"],
  ["nadia", "Backup routine", "Plans and quotes are backed up every night; restore test the first Monday of each month.", "method", "operations", "department"],
  ["nadia", "Van booking", "Book the van in the shared calendar; installations have priority over supplier pickups.", "rule", "operations", "department"],
  ["nadia", "Admin passwords location", "Stored in the company password manager vault 'Admin', never in documents.", "tool", "operations", "private"],
]

type Rule = { key: string; label: string; value: number; unit: string; status: "active" | "pending" | "changes_requested"; justification: string; comment?: string }
const RULES: Rule[] = [
  { key: "max_discount", label: "Maximum discount without director approval", value: 12, unit: "%", status: "active", justification: "Above 12 % the margin of a kitchen drops under the target." },
  { key: "deposit_new_customer", label: "Deposit for a new customer", value: 30, unit: "%", status: "active", justification: "Covers the material ordered before production." },
  { key: "quote_validity_days", label: "Quote validity", value: 30, unit: "days", status: "active", justification: "Wood prices change every month." },
  { key: "manager_review_threshold", label: "Quote amount reviewed by a manager", value: 15000, unit: "€", status: "active", justification: "Large projects block the workshop for weeks." },
  { key: "director_signature_threshold", label: "Quote amount signed by the director", value: 40000, unit: "€", status: "active", justification: "Commits more than a month of production." },
  { key: "payment_terms_days", label: "Maximum payment term", value: 45, unit: "days", status: "active", justification: "Legal maximum and cash constraint." },
  { key: "min_hourly_rate", label: "Minimum billed hourly rate", value: 54, unit: "€", status: "active", justification: "Below this the hour costs more than it earns." },
  { key: "repair_without_director", label: "After-sales repair approved without the director", value: 300, unit: "€", status: "active", justification: "Fast answer to customers on small defects." },
  { key: "max_free_samples", label: "Free samples per customer", value: 3, unit: "units", status: "active", justification: "Samples cost about 15 € each." },
  { key: "max_overtime_week", label: "Overtime per person per week", value: 8, unit: "hours", status: "pending", justification: "Peak season before Christmas." },
  { key: "hotel_discount", label: "Discount for hotel framework customers", value: 10, unit: "%", status: "changes_requested", justification: "Align all hotel customers on one rate.", comment: "Keep 8 % as signed with Hôtel des Flandres, and explain why 10 % is needed." },
]

async function main() {
  const [company] = await db.select({ id: companies.id }).from(companies).where(eq(companies.name, "Atelier Morel")).limit(1)
  if (!company) throw new Error("Run scripts/seed-kulsan-demo-company.ts first.")
  const people = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.companyId, company.id))
  for (const p of people) if (p.email.endsWith("@atelier-morel.demo")) await db.update(users).set({ email: p.email.replace("@atelier-morel.demo", "@kulsan.com") }).where(eq(users.id, p.id))
  const byName = async (local: string) => (await db.select({ id: users.id }).from(users).where(and(eq(users.companyId, company.id), like(users.email, `${local}@%`))).limit(1))[0]?.id
  const nadia = await byName("nadia"), claire = await byName("claire"), sophie = await byName("sophie"), leo = await byName("leo")
  if (!nadia || !claire) throw new Error("Demo people missing.")

  let cards = 0
  for (const [i, [title, content, kind, category, visibility = "company", status = "validated"]] of CARDS.entries()) {
    const exists = await db.select({ id: knowledgeItems.id }).from(knowledgeItems).where(and(eq(knowledgeItems.companyId, company.id), eq(knowledgeItems.title, title))).limit(1)
    if (exists.length) continue
    const author = [sophie, claire, leo, nadia][i % 4] ?? nadia
    await db.insert(knowledgeItems).values({ companyId: company.id, authorId: author, title, content, kind, category, visibility, status, sourceRef: "Demo data", validatedAt: status === "validated" ? new Date() : null })
    cards++
  }

  const people2 = { leo, sophie, claire, nadia, marc: await byName("marc") }
  for (const [who, title, content, kind, category, visibility] of OWNED) {
    const author = people2[who]
    if (!author) continue
    const exists = await db.select({ id: knowledgeItems.id }).from(knowledgeItems).where(and(eq(knowledgeItems.companyId, company.id), eq(knowledgeItems.title, title))).limit(1)
    if (exists.length) continue
    await db.insert(knowledgeItems).values({ companyId: company.id, authorId: author, title, content, kind, category, visibility, status: "validated", sourceRef: "Demo data", validatedAt: new Date() })
    cards++
  }

  let rules = 0
  for (const r of RULES) {
    const exists = await db.select({ id: harnessRules.id }).from(harnessRules).where(and(eq(harnessRules.companyId, company.id), eq(harnessRules.key, r.key))).limit(1)
    if (exists.length) continue
    const active = r.status === "active"
    await db.insert(harnessRules).values({
      companyId: company.id, key: r.key, label: r.label, value: r.value, unit: r.unit, status: r.status, justification: r.justification, sourceRef: "Demo data",
      proposedBy: sophie ?? nadia, approvedBy: active ? claire : null, approvedAt: active ? new Date() : null, version: active ? 1 : null,
      reviewerComment: r.comment ?? null, reviewedBy: r.comment ? claire : null,
    })
    rules++
  }

  const from = process.argv.find((a) => a.startsWith("--odoo-host="))?.split("=")[1]
  let odoo = "skipped"
  if (from) {
    const [src] = await db.select({ c: oauthConnections }).from(oauthConnections).where(and(eq(oauthConnections.provider, "odoo"), sql`${oauthConnections.metadata}->>'url' = ${"https://" + from}`)).limit(1)
    if (!src) throw new Error("No Odoo connection to that host.")
    await db.delete(oauthConnections).where(and(eq(oauthConnections.userId, nadia), eq(oauthConnections.provider, "odoo")))
    const { id: _id, createdAt: _c, updatedAt: _u, ...copy } = src.c as typeof src.c & { updatedAt?: Date }
    await db.insert(oauthConnections).values({ ...copy, userId: nadia })
    odoo = "connected for the admin"
  }
  console.log(`Atelier Morel: ${cards} card(s), ${rules} rule(s) added; Odoo ${odoo}.`)
  process.exit(0)
}

main().catch((e) => { console.error("Rich data seed failed:", e instanceof Error ? e.message : e); process.exit(1) })
