// Puts the "Atelier Morel" demo back to the start of the jury scenario: margin rule at 30 % (v1) only,
// no conversation, no card or quote created during a rehearsal. Documents, other rules and seeded cards stay.
// Run before each demo: npx tsx scripts/reset-kulsan-demo.ts
import { and, eq, inArray, isNull, like, ne, or } from "drizzle-orm"
import { db } from "../db"
import { companies, harnessRules, knowledgeItems, kulsanConversations, kulsanProjects, quotes, users } from "../db/schema"

// Test quote of the scenario: 1,000 € for 670 € of direct costs, so a 33 % margin.
const SEEDED_QUOTE = { reference: "Q-2026-014", customerName: "Acme", amountExclTax: 1000, directCost: 670 }

async function main() {
  const [company] = await db.select({ id: companies.id }).from(companies).where(eq(companies.name, "Atelier Morel")).limit(1)
  if (!company) throw new Error("Atelier Morel does not exist: run scripts/seed-kulsan-demo-company.ts first.")
  const companyId = company.id

  const [v1] = await db
    .select({ id: harnessRules.id })
    .from(harnessRules)
    .where(and(eq(harnessRules.companyId, companyId), eq(harnessRules.key, "min_gross_margin"), eq(harnessRules.version, 1)))
    .limit(1)
  if (!v1) throw new Error("The 30 % margin rule (v1) is missing: run scripts/seed-kulsan-demo-company.ts --stage=start.")

  const rules = await db
    .delete(harnessRules)
    .where(and(eq(harnessRules.companyId, companyId), eq(harnessRules.key, "min_gross_margin"), ne(harnessRules.id, v1.id)))
    .returning({ id: harnessRules.id })
  await db
    .update(harnessRules)
    .set({ status: "active", value: 30, archivedAt: null })
    .where(eq(harnessRules.id, v1.id))

  // Cards proposed in the chat during a rehearsal have no sourceRef or "My Kulsan chat"; seeded ones have their own.
  const cards = await db
    .delete(knowledgeItems)
    .where(and(eq(knowledgeItems.companyId, companyId), or(isNull(knowledgeItems.sourceRef), like(knowledgeItems.sourceRef, "My Kulsan%"), eq(knowledgeItems.status, "proposed"))))
    .returning({ id: knowledgeItems.id })

  const members = (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId))).map((u) => u.id)
  const conversations = members.length
    ? await db.delete(kulsanConversations).where(inArray(kulsanConversations.userId, members)).returning({ id: kulsanConversations.id })
    : []
  if (members.length) await db.delete(kulsanProjects).where(inArray(kulsanProjects.ownerId, members))

  const removedQuotes = await db
    .delete(quotes)
    .where(and(eq(quotes.companyId, companyId), ne(quotes.reference, SEEDED_QUOTE.reference)))
    .returning({ id: quotes.id })

  const [sophie] = await db.select({ id: users.id }).from(users).where(and(eq(users.companyId, companyId), eq(users.email, "sophie@kulsan.com"))).limit(1)
  const testQuote = await db.select({ id: quotes.id }).from(quotes).where(and(eq(quotes.companyId, companyId), eq(quotes.reference, SEEDED_QUOTE.reference))).limit(1)
  if (testQuote.length === 0 && sophie) await db.insert(quotes).values({ companyId, createdBy: sophie.id, ...SEEDED_QUOTE })

  console.log(
    `Demo reset: margin rule back to 30 % (v1), ${rules.length} later margin rule(s), ${cards.length} rehearsal card(s), ${conversations.length} conversation(s) and ${removedQuotes.length} quote(s) removed.`,
  )
  process.exit(0)
}

main().catch((e) => {
  console.error("Demo reset failed:", e instanceof Error ? e.message : e)
  process.exit(1)
})
